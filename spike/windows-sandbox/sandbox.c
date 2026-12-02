// Spike: runs one program confined on Windows, without administrator rights.
//
//   sandbox.exe --mode appcontainer|restricted|writerestricted|none
//               [--name NAME] [--net] [--read DIR]... [--write DIR]... [--grant-only]
//               -- COMMAND LINE
//
// The command line after " -- " is passed to CreateProcess as it was written.
// The standard handles and the C runtime's handle block (lpReserved2, which
// carries Node's IPC channel) are passed on, so that Node's spawn with 'ipc'
// works through it. The child runs in a job that dies with this process.
#include <windows.h>
#include <winternl.h>
#include <aclapi.h>
#include <sddl.h>
#include <userenv.h>
#include <stdio.h>
#include <stdlib.h>
#include <wchar.h>

#define MAX_DIRS 32

static void fail(const char *what) {
  fprintf(stderr, "sandbox: %s failed (%lu)\n", what, GetLastError());
  ExitProcess(125);
}

// Grants `sid` the access `mask` on `path`, inherited by everything below.
static DWORD grant(const wchar_t *path, PSID sid, DWORD mask, BOOL inherit) {
  PACL old = NULL, acl = NULL;
  PSECURITY_DESCRIPTOR sd = NULL;
  DWORD err = GetNamedSecurityInfoW(path, SE_FILE_OBJECT, DACL_SECURITY_INFORMATION, NULL, NULL, &old, NULL, &sd);
  if (err) return err;
  EXPLICIT_ACCESSW ea = {0};
  ea.grfAccessPermissions = mask;
  ea.grfAccessMode = GRANT_ACCESS;
  ea.grfInheritance = inherit ? SUB_CONTAINERS_AND_OBJECTS_INHERIT : NO_INHERITANCE;
  ea.Trustee.TrusteeForm = TRUSTEE_IS_SID;
  ea.Trustee.TrusteeType = TRUSTEE_IS_UNKNOWN;
  ea.Trustee.ptstrName = (LPWSTR)sid;
  err = SetEntriesInAclW(1, &ea, old, &acl);
  if (!err)
    err = SetNamedSecurityInfoW((LPWSTR)path, SE_FILE_OBJECT, DACL_SECURITY_INFORMATION, NULL, NULL, acl, NULL);
  LocalFree(acl);
  LocalFree(sd);
  return err;
}

// Adds an ACE on this folder alone, without walking what is below it (SetNamedSecurityInfo would).
static DWORD grant_here(const wchar_t *path, PSID sid, DWORD mask) {
  DWORD size = 0;
  GetFileSecurityW(path, DACL_SECURITY_INFORMATION, NULL, 0, &size);
  PSECURITY_DESCRIPTOR sd = LocalAlloc(LPTR, size);
  if (!GetFileSecurityW(path, DACL_SECURITY_INFORMATION, sd, size, &size)) return GetLastError();
  BOOL present, defaulted;
  PACL old = NULL, acl = NULL;
  GetSecurityDescriptorDacl(sd, &present, &old, &defaulted);
  EXPLICIT_ACCESSW ea = {0};
  ea.grfAccessPermissions = mask;
  ea.grfAccessMode = GRANT_ACCESS;
  ea.grfInheritance = NO_INHERITANCE;
  ea.Trustee.TrusteeForm = TRUSTEE_IS_SID;
  ea.Trustee.ptstrName = (LPWSTR)sid;
  DWORD err = SetEntriesInAclW(1, &ea, old, &acl);
  if (err) return err;
  SECURITY_DESCRIPTOR nsd;
  InitializeSecurityDescriptor(&nsd, SECURITY_DESCRIPTOR_REVISION);
  SetSecurityDescriptorDacl(&nsd, TRUE, acl, FALSE);
  err = SetFileSecurityW(path, DACL_SECURITY_INFORMATION, &nsd) ? 0 : GetLastError();
  LocalFree(acl);
  LocalFree(sd);
  return err;
}

static PSID container_sid(const wchar_t *name, BOOL create, SID_AND_ATTRIBUTES *caps, DWORD ncaps) {
  PSID sid = NULL;
  if (create) {
    HRESULT hr = CreateAppContainerProfile(name, name, L"Spaka's sandbox", ncaps ? caps : NULL, ncaps, &sid);
    if (SUCCEEDED(hr)) return sid;
    if (hr != HRESULT_FROM_WIN32(ERROR_ALREADY_EXISTS)) {
      fprintf(stderr, "sandbox: CreateAppContainerProfile failed (0x%08lx)\n", (unsigned long)hr);
      ExitProcess(125);
    }
  }
  if (FAILED(DeriveAppContainerSidFromAppContainerName(name, &sid))) fail("DeriveAppContainerSidFromAppContainerName");
  return sid;
}

static PSID sid_of(const wchar_t *text);
// The SID the restricted token's folders are granted to: of Spaka's own, not a container's.
static PSID custom_sid(void) { return sid_of(L"S-1-5-21-3141592653-589793238-462643383-2797"); }

static PSID sid_of(const wchar_t *text) {
  PSID sid = NULL;
  if (!ConvertStringSidToSidW(text, &sid)) fail("ConvertStringSidToSid");
  return sid;
}

// The token's logon session SID, which the session's named objects let in.
static PSID logon_sid(HANDLE token) {
  DWORD size = 0;
  GetTokenInformation(token, TokenGroups, NULL, 0, &size);
  TOKEN_GROUPS *groups = (TOKEN_GROUPS *)LocalAlloc(LPTR, size);
  if (!GetTokenInformation(token, TokenGroups, groups, size, &size)) fail("GetTokenInformation(groups)");
  for (DWORD i = 0; i < groups->GroupCount; i++)
    if ((groups->Groups[i].Attributes & SE_GROUP_LOGON_ID) == SE_GROUP_LOGON_ID) return groups->Groups[i].Sid;
  return NULL;
}

static PSID user_sid(HANDLE token) {
  DWORD size = 0;
  GetTokenInformation(token, TokenUser, NULL, 0, &size);
  TOKEN_USER *user = (TOKEN_USER *)LocalAlloc(LPTR, size);
  if (!GetTokenInformation(token, TokenUser, user, size, &size)) fail("GetTokenInformation(user)");
  return user->User.Sid;
}

// A restricted version of this process's token: Administrators deny-only, no
// privilege but traverse, and every access checked a second time against
// `restricting` (or only writes, with WRITE_RESTRICTED). Its default DACL
// lets the restricting SIDs open what the process itself creates.
static HANDLE restricted_token(PSID custom, BOOL write_only, BOOL with_user) {
  HANDLE token;
  if (!OpenProcessToken(GetCurrentProcess(), TOKEN_ALL_ACCESS, &token)) fail("OpenProcessToken");
  PSID logon = logon_sid(token), user = user_sid(token);
  SID_AND_ATTRIBUTES disable[1] = {{sid_of(L"S-1-5-32-544"), 0}};
  SID_AND_ATTRIBUTES restrict_[7];
  DWORD n = 0;
  restrict_[n++].Sid = custom;
  restrict_[n++].Sid = sid_of(L"S-1-1-0");  // Everyone
  restrict_[n++].Sid = sid_of(L"S-1-5-12"); // RESTRICTED
  if (!write_only) restrict_[n++].Sid = sid_of(L"S-1-5-32-545"); // Users: the system's files
  if (logon) restrict_[n++].Sid = logon;
  if (with_user) restrict_[n++].Sid = user; // diagnosis only: lets in all the user's files
  for (DWORD i = 0; i < n; i++) restrict_[i].Attributes = 0;
  HANDLE out;
  if (!CreateRestrictedToken(token, DISABLE_MAX_PRIVILEGE | (write_only ? WRITE_RESTRICTED : 0), 1, disable, 0, NULL,
                             n, restrict_, &out)) {
    fprintf(stderr, "sandbox: CreateRestrictedToken failed (%lu); without disabling Administrators: ", GetLastError());
    if (CreateRestrictedToken(token, DISABLE_MAX_PRIVILEGE | (write_only ? WRITE_RESTRICTED : 0), 0, NULL, 0, NULL, n,
                              restrict_, &out))
      fputs("works\n", stderr);
    else
      fail("CreateRestrictedToken again");
  }
  // The default DACL: the user, SYSTEM, the logon session, RESTRICTED and the custom SID.
  PSID owners[5] = {user, sid_of(L"S-1-5-18"), sid_of(L"S-1-5-12"), custom, logon};
  DWORD count = logon ? 5 : 4;
  DWORD size = sizeof(ACL);
  for (DWORD i = 0; i < count; i++) size += sizeof(ACCESS_ALLOWED_ACE) + GetLengthSid(owners[i]);
  PACL dacl = (PACL)LocalAlloc(LPTR, size);
  InitializeAcl(dacl, size, ACL_REVISION);
  for (DWORD i = 0; i < count; i++) AddAccessAllowedAce(dacl, ACL_REVISION, GENERIC_ALL, owners[i]);
  TOKEN_DEFAULT_DACL dd = {dacl};
  if (!SetTokenInformation(out, TokenDefaultDacl, &dd, sizeof dd)) fail("SetTokenInformation(default DACL)");
  return out;
}

typedef NTSTATUS(NTAPI *NtCreateDirectoryObject_t)(PHANDLE, ACCESS_MASK, POBJECT_ATTRIBUTES);

// Creates (or opens) an object directory, such as MSYS2's in \BaseNamedObjects,
// open to every container, at low integrity; the handle keeps it alive.
static HANDLE object_dir(const wchar_t *path, PSID sid) {
  NtCreateDirectoryObject_t create =
      (NtCreateDirectoryObject_t)GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "NtCreateDirectoryObject");
  wchar_t *text = NULL;
  ConvertSidToStringSidW(sid, &text);
  wchar_t sddl[512];
  swprintf(sddl, 512, L"D:(A;;GA;;;WD)(A;;GA;;;AC)(A;;GA;;;RC)(A;;GA;;;%ls)S:(ML;;NW;;;LW)", text);
  PSECURITY_DESCRIPTOR sd = NULL;
  if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl, SDDL_REVISION_1, &sd, NULL)) fail("SDDL");
  UNICODE_STRING name;
  RtlInitUnicodeString(&name, path);
  OBJECT_ATTRIBUTES oa;
  InitializeObjectAttributes(&oa, &name, OBJ_OPENIF | OBJ_CASE_INSENSITIVE, NULL, sd);
  HANDLE dir = NULL;
  NTSTATUS st = create(&dir, 0x000F000F, &oa);
  if (st < 0) fprintf(stderr, "sandbox: NtCreateDirectoryObject failed (0x%08lx)\n", (unsigned long)st);
  else if (st == 0x40000000) fprintf(stderr, "sandbox: the object directory already existed\n");
  return dir;
}

// As a stand-in for a shell (bash.exe, powershell.exe): SPAKA_SANDBOX_FOR_<NAME>
// holds the real program and its first arguments, "path|args". The command
// line after this program's own name is passed on as it is. Inside the
// sandbox already (a nested call), the real program runs as it is.
static wchar_t *stand_in(const wchar_t **mode) {
  wchar_t self[MAX_PATH];
  GetModuleFileNameW(NULL, self, MAX_PATH);
  wchar_t *base = wcsrchr(self, L'\\');
  base = base ? base + 1 : self;
  wchar_t *dot = wcsrchr(base, L'.');
  if (dot) *dot = 0;
  wchar_t var[128];
  swprintf(var, 128, L"SPAKA_SANDBOX_FOR_%ls", base);
  _wcsupr(var);
  const wchar_t *target = _wgetenv(var);
  if (!target) return NULL;
  wchar_t *copy = _wcsdup(target), *bar = wcschr(copy, L'|');
  const wchar_t *first = L"";
  if (bar) {
    *bar = 0;
    first = bar + 1;
  }
  wchar_t *raw = GetCommandLineW();
  if (*raw == L'"') {
    raw = wcschr(raw + 1, L'"');
    raw = raw ? raw + 1 : L"";
  } else
    while (*raw && *raw != L' ' && *raw != L'\t') raw++;
  while (*raw == L' ' || *raw == L'\t') raw++;
  size_t size = wcslen(copy) + wcslen(first) + wcslen(raw) + 8;
  wchar_t *command = malloc(size * sizeof(wchar_t));
  swprintf(command, size, L"\"%ls\" %ls%ls%ls", copy, first, *first ? L" " : L"", raw);
  const wchar_t *m = _wgetenv(L"SPAKA_SANDBOX_MODE");
  *mode = _wgetenv(L"SPAKA_SANDBOX_INSIDE") ? L"none" : (m ? m : L"restricted");
  SetEnvironmentVariableW(L"SPAKA_SANDBOX_INSIDE", L"1");
  return command;
}

int wmain(int argc, wchar_t **argv) {
  const wchar_t *mode = L"appcontainer", *name = L"Spaka.Sandbox.Spike";
  wchar_t *standin = stand_in(&mode);
  if (standin) argc = 1;
  const wchar_t *reads[MAX_DIRS], *writes[MAX_DIRS], *metas[MAX_DIRS];
  int nreads = 0, nwrites = 0, nmetas = 0;
  BOOL net = FALSE, grant_only = FALSE;
  const wchar_t *objdir = NULL;
  for (int i = 1; i < argc; i++) {
    if (!wcscmp(argv[i], L"--")) break;
    if (!wcscmp(argv[i], L"--mode") && i + 1 < argc) mode = argv[++i];
    else if (!wcscmp(argv[i], L"--name") && i + 1 < argc) name = argv[++i];
    else if (!wcscmp(argv[i], L"--read") && i + 1 < argc && nreads < MAX_DIRS) reads[nreads++] = argv[++i];
    else if (!wcscmp(argv[i], L"--write") && i + 1 < argc && nwrites < MAX_DIRS) writes[nwrites++] = argv[++i];
    else if (!wcscmp(argv[i], L"--meta") && i + 1 < argc && nmetas < MAX_DIRS) metas[nmetas++] = argv[++i];
    else if (!wcscmp(argv[i], L"--objdir") && i + 1 < argc) objdir = argv[++i];
    else if (!wcscmp(argv[i], L"--net")) net = TRUE;
    else if (!wcscmp(argv[i], L"--grant-only")) grant_only = TRUE;
    else {
      fwprintf(stderr, L"sandbox: unknown option %ls\n", argv[i]);
      return 125;
    }
  }
  wchar_t *command = standin ? NULL : wcsstr(GetCommandLineW(), L" -- ");
  if (!command && !grant_only && !standin) {
    fputs("sandbox: no command after --\n", stderr);
    return 125;
  }
  if (command) command = _wcsdup(command + 4);
  if (standin) command = standin;

  BOOL container = !wcscmp(mode, L"appcontainer");
  BOOL restricted = !wcscmp(mode, L"restricted") || !wcscmp(mode, L"writerestricted") || !wcscmp(mode, L"restricteduser");
  SID_AND_ATTRIBUTES caps[1];
  DWORD ncaps = 0;
  if (net) caps[ncaps++] = (SID_AND_ATTRIBUTES){sid_of(L"S-1-15-3-1"), SE_GROUP_ENABLED}; // internetClient
  // The same SID for both kinds: the container's, granted on the folders.
  BOOL none = !container && !restricted && !grant_only && !nreads && !nwrites && !nmetas;
  PSID sid = none ? NULL : container_sid(name, TRUE, caps, ncaps);

  LARGE_INTEGER t0, t1, freq;
  QueryPerformanceFrequency(&freq);
  QueryPerformanceCounter(&t0);
  PSID both[2] = {sid, none ? NULL : custom_sid()};
  for (int k = 0; k < (none ? 0 : 2); k++) {
    for (int i = 0; i < nreads; i++) {
      DWORD err = grant(reads[i], both[k], FILE_GENERIC_READ | FILE_GENERIC_EXECUTE, TRUE);
      if (err) fwprintf(stderr, L"sandbox: granting read on %ls failed (%lu)\n", reads[i], err);
    }
    for (int i = 0; i < nwrites; i++) {
      DWORD err = grant(writes[i], both[k], FILE_GENERIC_READ | FILE_GENERIC_WRITE | FILE_GENERIC_EXECUTE | DELETE, TRUE);
      if (err) fwprintf(stderr, L"sandbox: granting write on %ls failed (%lu)\n", writes[i], err);
    }
    // Their attributes only, on this folder alone: Node's realpath reads each folder above a file.
    for (int i = 0; i < nmetas; i++) {
      DWORD err = grant_here(metas[i], both[k], FILE_READ_ATTRIBUTES | SYNCHRONIZE);
      if (err) fwprintf(stderr, L"sandbox: granting attributes on %ls failed (%lu)\n", metas[i], err);
    }
  }
  QueryPerformanceCounter(&t1);
  if (grant_only) {
    printf("granted in %.1f ms\n", (t1.QuadPart - t0.QuadPart) * 1000.0 / freq.QuadPart);
    return 0;
  }

  if (objdir) object_dir(objdir, sid);

  STARTUPINFOW own;
  GetStartupInfoW(&own);
  STARTUPINFOEXW si;
  ZeroMemory(&si, sizeof si);
  si.StartupInfo.cb = sizeof si;
  si.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
  si.StartupInfo.hStdInput = GetStdHandle(STD_INPUT_HANDLE);
  si.StartupInfo.hStdOutput = GetStdHandle(STD_OUTPUT_HANDLE);
  si.StartupInfo.hStdError = GetStdHandle(STD_ERROR_HANDLE);
  si.StartupInfo.cbReserved2 = own.cbReserved2;
  si.StartupInfo.lpReserved2 = own.lpReserved2;

  SECURITY_CAPABILITIES sc = {0};
  DWORD flags = CREATE_SUSPENDED | CREATE_UNICODE_ENVIRONMENT;
  if (container) {
    sc.AppContainerSid = sid;
    sc.Capabilities = ncaps ? caps : NULL;
    sc.CapabilityCount = ncaps;
    SIZE_T size = 0;
    InitializeProcThreadAttributeList(NULL, 1, 0, &size);
    si.lpAttributeList = (LPPROC_THREAD_ATTRIBUTE_LIST)HeapAlloc(GetProcessHeap(), 0, size);
    if (!InitializeProcThreadAttributeList(si.lpAttributeList, 1, 0, &size)) fail("InitializeProcThreadAttributeList");
    if (!UpdateProcThreadAttribute(si.lpAttributeList, 0, PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES, &sc, sizeof sc,
                                   NULL, NULL))
      fail("UpdateProcThreadAttribute");
    flags |= EXTENDED_STARTUPINFO_PRESENT;
  }

  HANDLE job = CreateJobObjectW(NULL, NULL);
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits = {0};
  limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
  SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof limits);

  PROCESS_INFORMATION pi;
  BOOL ok;
  if (restricted) {
    HANDLE token = restricted_token(custom_sid(), !wcscmp(mode, L"writerestricted"), !wcscmp(mode, L"restricteduser"));
    ok = CreateProcessAsUserW(token, NULL, command, NULL, NULL, TRUE, flags, NULL, NULL, &si.StartupInfo, &pi);
  } else {
    ok = CreateProcessW(NULL, command, NULL, NULL, TRUE, flags, NULL, NULL, &si.StartupInfo, &pi);
  }
  if (!ok) fail("CreateProcess");
  if (!AssignProcessToJobObject(job, pi.hProcess)) fprintf(stderr, "sandbox: no job (%lu)\n", GetLastError());
  ResumeThread(pi.hThread);
  CloseHandle(pi.hThread);
  WaitForSingleObject(pi.hProcess, INFINITE);
  DWORD code = 1;
  GetExitCodeProcess(pi.hProcess, &code);
  return (int)code;
}
