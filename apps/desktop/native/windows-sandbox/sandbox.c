// Spaka's sandbox on Windows (ADR 0019, Q606, Q610): runs one program under a
// restricted version of the maker's own token, which needs no administrator
// rights. Every access is checked a second time against a few SIDs: Spaka's
// own, Everyone, Users and RESTRICTED, never the logon session's (Q812). The
// maker's files grant none of them, so the program neither reads nor writes
// them; the system's grant Users, so it reads them; the folders Spaka grants
// its SID, it may write. The maker's processes and the session's named objects
// let in the logon session's SID, so the program opens none of them.
//
//   spaka-sandbox.exe [--as antigravity] [--grant DIR]... [--grant-read DIR]... [--attributes DIR]... [-- COMMAND LINE]
//   spaka-sandbox.exe --protect PID
//
// --grant gives Spaka's SID the right to change DIR and all it holds, by an
// entry its files inherit; --grant-read the right to read and run it;
// --attributes the right to read DIR's attributes, on DIR alone, which Node
// needs of each folder above a file it runs. A folder that has the entry
// already is left as it is. With no command line, it only grants.
//
// --protect closes process PID, Spaka's main process, to the confined
// programs (Q811): its access list, its threads' and those of what it starts
// from then on let in the maker and the system alone. The maker's default
// access list lets the logon session's SID read a process's memory, which
// the confined token no longer holds (Q812): this is a second lock. The
// launcher closes its own process so too.
//
// Before it starts a program, it lets its SID create objects in the session's
// named objects (Q812), by an entry no object made there inherits: what the
// program makes there it holds, but neither it nor any other confined program
// opens an object there by its name.
//
// The command line after " -- " is passed to CreateProcess as it was
// written. The standard handles and the C runtime's handle block (which
// carries Node's IPC channel) are passed on. The program runs in a job that
// dies with this one, and may not touch the maker's windows or clipboard.
//
// Copied under another name, powershell.exe for instance, it stands in for
// that program: SPAKA_SANDBOX_FOR_POWERSHELL names the real one, followed by
// "|" and the arguments to put first, and the command line after this
// program's own name is passed on. Run under a restricted token already, it
// starts the program as it is, under the token it inherits.
//
// Built by scripts/build-sandbox.mjs with zig cc for x86_64-windows-gnu.
#include <windows.h>
#include <aclapi.h>
#include <sddl.h>
#include <stdio.h>
#include <stdlib.h>
#include <tlhelp32.h>
#include <wchar.h>
#include <winternl.h>

NTSTATUS NTAPI NtOpenDirectoryObject(PHANDLE, ACCESS_MASK, POBJECT_ATTRIBUTES);

#define MAX_DIRS 64
#define FAILED_TO_START 125

// Spaka's SID, the same on every machine: what it is granted is reached only by
// a program that holds it, and only with the maker's own rights besides (Q609).
static const wchar_t *SPAKA_SID = L"S-1-5-21-3141592653-589793238-462643383-2797";
// Google's Antigravity CLI's own SID (Q809), with --as antigravity, in place of
// Spaka's for its grants and its token: it keeps a Google token in its folder,
// which no other confined program, holding Spaka's SID, may read.
static const wchar_t *ANTIGRAVITY_SID = L"S-1-5-21-3141592653-589793238-462643383-2798";
// The SID this run grants and confines with.
static const wchar_t *own_sid = NULL;

static void fail(const char *what) {
  fprintf(stderr, "spaka-sandbox: %s failed (%lu)\n", what, GetLastError());
  ExitProcess(FAILED_TO_START);
}

static PSID sid_of(const wchar_t *text) {
  PSID sid = NULL;
  if (!ConvertStringSidToSidW(text, &sid)) fail("ConvertStringSidToSid");
  return sid;
}

// Whether `acl` holds an entry of its own (not inherited) allowing `sid` at least `mask`, with `inherit`.
static BOOL has_entry(PACL acl, PSID sid, DWORD mask, BYTE inherit) {
  if (!acl) return FALSE;
  for (DWORD i = 0; i < acl->AceCount; i++) {
    ACCESS_ALLOWED_ACE *ace;
    if (!GetAce(acl, i, (void **)&ace) || ace->Header.AceType != ACCESS_ALLOWED_ACE_TYPE) continue;
    if (ace->Header.AceFlags & INHERITED_ACE) continue;
    if ((ace->Header.AceFlags & (OBJECT_INHERIT_ACE | CONTAINER_INHERIT_ACE)) != inherit) continue;
    if ((ace->Mask & mask) == mask && EqualSid((PSID)&ace->SidStart, sid)) return TRUE;
  }
  return FALSE;
}

// Grants `sid` the access `mask` on `path` and, inherited, on all it holds:
// SetSecurityInfo writes it down to each file once. The folder (or file) is
// opened itself, never through a junction or a link put in its place (a
// confined program may write where a website's folder is): one is refused.
static DWORD grant_tree(const wchar_t *path, PSID sid, DWORD mask) {
  HANDLE dir = CreateFileW(path, READ_CONTROL | WRITE_DAC, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL,
                           OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT, NULL);
  if (dir == INVALID_HANDLE_VALUE) return GetLastError();
  // A junction or a link (a name surrogate) is refused; OneDrive's placeholders,
  // reparse points too, are folders and files of their own and granted.
  FILE_ATTRIBUTE_TAG_INFO tag;
  if (!GetFileInformationByHandleEx(dir, FileAttributeTagInfo, &tag, sizeof tag)) {
    DWORD err = GetLastError();
    CloseHandle(dir);
    return err;
  }
  if ((tag.FileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) && IsReparseTagNameSurrogate(tag.ReparseTag)) {
    CloseHandle(dir);
    return ERROR_CANT_ACCESS_FILE;
  }
  PACL old = NULL, acl = NULL;
  PSECURITY_DESCRIPTOR sd = NULL;
  DWORD err = GetSecurityInfo(dir, SE_FILE_OBJECT, DACL_SECURITY_INFORMATION, NULL, NULL, &old, NULL, &sd);
  if (err) {
    CloseHandle(dir);
    return err;
  }
  if (has_entry(old, sid, mask, OBJECT_INHERIT_ACE | CONTAINER_INHERIT_ACE)) {
    LocalFree(sd);
    CloseHandle(dir);
    return 0;
  }
  EXPLICIT_ACCESSW ea = {0};
  ea.grfAccessPermissions = mask;
  ea.grfAccessMode = GRANT_ACCESS;
  ea.grfInheritance = SUB_CONTAINERS_AND_OBJECTS_INHERIT;
  ea.Trustee.TrusteeForm = TRUSTEE_IS_SID;
  ea.Trustee.TrusteeType = TRUSTEE_IS_UNKNOWN;
  ea.Trustee.ptstrName = (LPWSTR)sid;
  err = SetEntriesInAclW(1, &ea, old, &acl);
  if (!err) err = SetSecurityInfo(dir, SE_FILE_OBJECT, DACL_SECURITY_INFORMATION, NULL, NULL, acl, NULL);
  LocalFree(acl);
  LocalFree(sd);
  CloseHandle(dir);
  return err;
}

// Grants `sid` the access `mask` on `path` alone: SetFileSecurity does not walk
// what is below, where SetNamedSecurityInfo on the maker's folder took 14 s.
static DWORD grant_here(const wchar_t *path, PSID sid, DWORD mask) {
  DWORD size = 0;
  GetFileSecurityW(path, DACL_SECURITY_INFORMATION, NULL, 0, &size);
  if (!size) return GetLastError();
  PSECURITY_DESCRIPTOR sd = LocalAlloc(LPTR, size);
  if (!GetFileSecurityW(path, DACL_SECURITY_INFORMATION, sd, size, &size)) {
    DWORD err = GetLastError();
    LocalFree(sd);
    return err;
  }
  BOOL present = FALSE, defaulted = FALSE;
  PACL old = NULL, acl = NULL;
  GetSecurityDescriptorDacl(sd, &present, &old, &defaulted);
  if (has_entry(old, sid, mask, 0)) {
    LocalFree(sd);
    return 0;
  }
  EXPLICIT_ACCESSW ea = {0};
  ea.grfAccessPermissions = mask;
  ea.grfAccessMode = GRANT_ACCESS;
  ea.grfInheritance = NO_INHERITANCE;
  ea.Trustee.TrusteeForm = TRUSTEE_IS_SID;
  ea.Trustee.TrusteeType = TRUSTEE_IS_UNKNOWN;
  ea.Trustee.ptstrName = (LPWSTR)sid;
  DWORD err = SetEntriesInAclW(1, &ea, old, &acl);
  if (!err) {
    SECURITY_DESCRIPTOR fresh;
    InitializeSecurityDescriptor(&fresh, SECURITY_DESCRIPTOR_REVISION);
    SetSecurityDescriptorDacl(&fresh, TRUE, acl, FALSE);
    err = SetFileSecurityW(path, DACL_SECURITY_INFORMATION, &fresh) ? 0 : GetLastError();
  }
  LocalFree(acl);
  LocalFree(sd);
  return err;
}

static void *token_info(HANDLE token, TOKEN_INFORMATION_CLASS kind) {
  DWORD size = 0;
  GetTokenInformation(token, kind, NULL, 0, &size);
  void *info = LocalAlloc(LPTR, size);
  if (!GetTokenInformation(token, kind, info, size, &size)) fail("GetTokenInformation");
  return info;
}

// An access list that gives each of `owners` everything, and no one else anything.
static PACL owners_dacl(PSID *owners, DWORD count) {
  DWORD size = sizeof(ACL);
  for (DWORD i = 0; i < count; i++) size += sizeof(ACCESS_ALLOWED_ACE) + GetLengthSid(owners[i]);
  PACL dacl = LocalAlloc(LPTR, size);
  InitializeAcl(dacl, size, ACL_REVISION);
  for (DWORD i = 0; i < count; i++) AddAccessAllowedAce(dacl, ACL_REVISION, GENERIC_ALL, owners[i]);
  return dacl;
}

// Closes the unconfined process `pid` to the confined programs (Q811): it, its
// threads, and through its token's default access list, what it creates from
// then on, its threads and the processes it starts, let in the maker and the
// system alone, never the logon session's SID.
static DWORD protect(DWORD pid) {
  // This process's own through its pseudo-handle, which its access list does not limit.
  BOOL self = pid == GetCurrentProcessId();
  HANDLE process =
      self ? GetCurrentProcess() : OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | READ_CONTROL | WRITE_DAC, FALSE, pid);
  if (!process) return GetLastError();
  HANDLE token;
  if (!OpenProcessToken(process, TOKEN_QUERY | TOKEN_ADJUST_DEFAULT, &token)) {
    DWORD err = GetLastError();
    if (!self) CloseHandle(process);
    return err;
  }
  PSID owners[2] = {((TOKEN_USER *)token_info(token, TokenUser))->User.Sid, sid_of(L"S-1-5-18")};
  PACL dacl = owners_dacl(owners, 2);
  TOKEN_DEFAULT_DACL dd = {dacl};
  DWORD err = SetTokenInformation(token, TokenDefaultDacl, &dd, sizeof dd) ? 0 : GetLastError();
  if (!err) err = SetSecurityInfo(process, SE_KERNEL_OBJECT, DACL_SECURITY_INFORMATION, NULL, NULL, dacl, NULL);
  // Its threads made already: a thread's context holds what its registers held.
  HANDLE threads = err ? INVALID_HANDLE_VALUE : CreateToolhelp32Snapshot(TH32CS_SNAPTHREAD, 0);
  if (!err && threads == INVALID_HANDLE_VALUE) err = GetLastError();
  if (threads != INVALID_HANDLE_VALUE) {
    THREADENTRY32 entry = {sizeof entry};
    for (BOOL more = Thread32First(threads, &entry); more; more = Thread32Next(threads, &entry)) {
      if (entry.th32OwnerProcessID != pid) continue;
      HANDLE thread = OpenThread(WRITE_DAC | THREAD_QUERY_LIMITED_INFORMATION, FALSE, entry.th32ThreadID);
      // One that ended since the snapshot is left, and one the maker may not
      // change: made by SYSTEM or a service, whose access list lets in no
      // confined program either, or by an elevated program, whose high
      // integrity a confined program can't read up to. So is another
      // process's that took its number since.
      if (!thread) {
        DWORD open_err = GetLastError();
        if (open_err != ERROR_INVALID_PARAMETER && open_err != ERROR_ACCESS_DENIED && !err) err = open_err;
        continue;
      }
      if (GetProcessIdOfThread(thread) == pid) {
        DWORD set_err = SetSecurityInfo(thread, SE_KERNEL_OBJECT, DACL_SECURITY_INFORMATION, NULL, NULL, dacl, NULL);
        if (set_err && !err) err = set_err;
      }
      CloseHandle(thread);
    }
    CloseHandle(threads);
  }
  LocalFree(dacl);
  CloseHandle(token);
  if (!self) CloseHandle(process);
  return err;
}

// Lets `sid` create objects in the session's named objects (Q812), by an entry
// no object made there inherits: the objects made there inherit the logon
// session's SID, the maker and the system, so a confined program holds what it
// made, and opens nothing there by its name. The session's directory lets in
// the logon session's SID, which the confined token does not hold: without it,
// Windows PowerShell's web requests fail (rasapi32.dll does not start), and
// any program that names a mutex or an event.
static DWORD grant_named_objects(PSID sid) {
  DWORD session = 0;
  if (!ProcessIdToSessionId(GetCurrentProcessId(), &session)) return GetLastError();
  if (!session) return 0;
  wchar_t path[64];
  swprintf(path, 64, L"\\Sessions\\%lu\\BaseNamedObjects", session);
  UNICODE_STRING name;
  RtlInitUnicodeString(&name, path);
  OBJECT_ATTRIBUTES oa;
  InitializeObjectAttributes(&oa, &name, OBJ_CASE_INSENSITIVE, NULL, NULL);
  HANDLE dir;
  NTSTATUS status = NtOpenDirectoryObject(&dir, READ_CONTROL | WRITE_DAC, &oa);
  if (status < 0) return RtlNtStatusToDosError(status);
  PACL old = NULL, acl = NULL;
  PSECURITY_DESCRIPTOR sd = NULL;
  DWORD err = GetSecurityInfo(dir, SE_KERNEL_OBJECT, DACL_SECURITY_INFORMATION, NULL, NULL, &old, NULL, &sd);
  if (!err && !has_entry(old, sid, 0xF, 0)) {
    EXPLICIT_ACCESSW ea = {0};
    ea.grfAccessPermissions = 0xF;
    ea.grfAccessMode = GRANT_ACCESS;
    ea.grfInheritance = NO_INHERITANCE;
    ea.Trustee.TrusteeForm = TRUSTEE_IS_SID;
    ea.Trustee.TrusteeType = TRUSTEE_IS_UNKNOWN;
    ea.Trustee.ptstrName = (LPWSTR)sid;
    err = SetEntriesInAclW(1, &ea, old, &acl);
    if (!err) err = SetSecurityInfo(dir, SE_KERNEL_OBJECT, DACL_SECURITY_INFORMATION, NULL, NULL, acl, NULL);
  }
  LocalFree(acl);
  LocalFree(sd);
  CloseHandle(dir);
  return err;
}

// The restricted version of this process's token.
static HANDLE restricted_token(void) {
  HANDLE token;
  if (!OpenProcessToken(GetCurrentProcess(), TOKEN_ALL_ACCESS, &token)) fail("OpenProcessToken");
  PSID user = ((TOKEN_USER *)token_info(token, TokenUser))->User.Sid;
  PSID spaka = sid_of(own_sid);
  // Users lets in the system's files; Everyone what is open to all; RESTRICTED
  // the maker's registry, read only, which PowerShell and .NET read as they
  // start, and the window station and the desktop, which let it in. Never the
  // logon session's SID (Q812): every process of the maker's lets it read its
  // memory, their browser's among them, and every named object of the session
  // lets it in whole.
  SID_AND_ATTRIBUTES restricting[4] = {
      {spaka, 0}, {sid_of(L"S-1-1-0"), 0}, {sid_of(L"S-1-5-32-545"), 0}, {sid_of(L"S-1-5-12"), 0}};
  // An administrator's token, where Windows does not ask before elevating, keeps Administrators deny-only.
  SID_AND_ATTRIBUTES disabled[1] = {{sid_of(L"S-1-5-32-544"), 0}};
  HANDLE out;
  if (!CreateRestrictedToken(token, DISABLE_MAX_PRIVILEGE, 1, disabled, 0, NULL, 4, restricting, &out))
    fail("CreateRestrictedToken");
  // What the program creates, its own SID may open again: its own process, its
  // pipes. Without it the default DACL lets in the maker alone, whom the second
  // check does not count. Its own SID alone of Spaka's: a program under one
  // SID can't open another's process and read its memory, Antigravity's
  // Google token in it (Q809).
  PSID owners[3] = {user, sid_of(L"S-1-5-18"), spaka};
  TOKEN_DEFAULT_DACL dd = {owners_dacl(owners, 3)};
  if (!SetTokenInformation(out, TokenDefaultDacl, &dd, sizeof dd)) fail("SetTokenInformation");
  return out;
}

// The command line for the real program this one stands in for, or NULL when
// it is not standing in for any.
static wchar_t *stand_in(void) {
  wchar_t self[MAX_PATH];
  if (!GetModuleFileNameW(NULL, self, MAX_PATH)) return NULL;
  wchar_t *name = wcsrchr(self, L'\\');
  name = name ? name + 1 : self;
  wchar_t *dot = wcsrchr(name, L'.');
  if (dot) *dot = 0;
  wchar_t variable[MAX_PATH + 32];
  swprintf(variable, MAX_PATH + 32, L"SPAKA_SANDBOX_FOR_%ls", name);
  _wcsupr(variable);
  const wchar_t *target = _wgetenv(variable);
  if (!target || !*target) return NULL;
  wchar_t *program = _wcsdup(target), *bar = wcschr(program, L'|');
  const wchar_t *first = L"";
  if (bar) {
    *bar = 0;
    first = bar + 1;
  }
  // This program's own name, quoted or not, then the rest as it was written.
  wchar_t *rest = GetCommandLineW();
  if (*rest == L'"') {
    rest = wcschr(rest + 1, L'"');
    rest = rest ? rest + 1 : L"";
  } else
    while (*rest && *rest != L' ' && *rest != L'\t') rest++;
  while (*rest == L' ' || *rest == L'\t') rest++;
  size_t size = wcslen(program) + wcslen(first) + wcslen(rest) + 8;
  wchar_t *command = malloc(size * sizeof(wchar_t));
  swprintf(command, size, L"\"%ls\"%ls%ls%ls%ls", program, *first ? L" " : L"", first, *rest ? L" " : L"", rest);
  return command;
}

int wmain(int argc, wchar_t **argv) {
  wchar_t *command = stand_in();
  const wchar_t *grants[MAX_DIRS], *reads[MAX_DIRS], *attributes[MAX_DIRS];
  int ngrants = 0, nreads = 0, nattributes = 0;
  own_sid = SPAKA_SID;
  if (!command) {
    if (argc == 3 && !wcscmp(argv[1], L"--protect")) {
      wchar_t *end;
      unsigned long pid = wcstoul(argv[2], &end, 10);
      if (*end || !pid) {
        fwprintf(stderr, L"spaka-sandbox: no process %ls\n", argv[2]);
        return FAILED_TO_START;
      }
      DWORD err = protect((DWORD)pid);
      if (err) fwprintf(stderr, L"spaka-sandbox: protecting process %lu failed (%lu)\n", pid, err);
      return err ? 1 : 0;
    }
    for (int i = 1; i < argc; i++) {
      if (!wcscmp(argv[i], L"--")) break;
      if (i + 1 < argc && !wcscmp(argv[i], L"--as") && !wcscmp(argv[i + 1], L"antigravity")) {
        own_sid = ANTIGRAVITY_SID;
        i++;
      } else if (i + 1 < argc && !wcscmp(argv[i], L"--grant") && ngrants < MAX_DIRS) grants[ngrants++] = argv[++i];
      else if (i + 1 < argc && !wcscmp(argv[i], L"--grant-read") && nreads < MAX_DIRS) reads[nreads++] = argv[++i];
      else if (i + 1 < argc && !wcscmp(argv[i], L"--attributes") && nattributes < MAX_DIRS)
        attributes[nattributes++] = argv[++i];
      else {
        fwprintf(stderr, L"spaka-sandbox: unknown option %ls\n", argv[i]);
        return FAILED_TO_START;
      }
    }
    wchar_t *after = wcsstr(GetCommandLineW(), L" -- ");
    if (after) command = _wcsdup(after + 4);
  }

  int failed = 0;
  if (ngrants || nreads || nattributes) {
    PSID spaka = sid_of(own_sid);
    DWORD read = FILE_GENERIC_READ | FILE_GENERIC_EXECUTE;
    for (int i = 0; i < ngrants; i++) {
      DWORD err = grant_tree(grants[i], spaka, read | FILE_GENERIC_WRITE | DELETE);
      if (err) failed = fwprintf(stderr, L"spaka-sandbox: granting %ls failed (%lu)\n", grants[i], err);
    }
    for (int i = 0; i < nreads; i++) {
      DWORD err = grant_tree(reads[i], spaka, read);
      if (err) failed = fwprintf(stderr, L"spaka-sandbox: granting reading %ls failed (%lu)\n", reads[i], err);
    }
    for (int i = 0; i < nattributes; i++) {
      DWORD err = grant_here(attributes[i], spaka, FILE_READ_ATTRIBUTES | SYNCHRONIZE);
      if (err)
        failed = fwprintf(stderr, L"spaka-sandbox: granting the attributes of %ls failed (%lu)\n", attributes[i], err);
    }
  }
  if (!command) return failed ? 1 : 0;

  // Already inside, under a restricted token: the program inherits it as it is.
  HANDLE current;
  if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &current)) fail("OpenProcessToken");
  BOOL inside = IsTokenRestricted(current);
  CloseHandle(current);

  STARTUPINFOW own;
  GetStartupInfoW(&own);
  STARTUPINFOW si;
  ZeroMemory(&si, sizeof si);
  si.cb = sizeof si;
  si.dwFlags = STARTF_USESTDHANDLES;
  si.hStdInput = GetStdHandle(STD_INPUT_HANDLE);
  si.hStdOutput = GetStdHandle(STD_OUTPUT_HANDLE);
  si.hStdError = GetStdHandle(STD_ERROR_HANDLE);
  si.cbReserved2 = own.cbReserved2;
  si.lpReserved2 = own.lpReserved2;
  // No console of its own when this one has none: no window shows.
  DWORD flags = CREATE_SUSPENDED | CREATE_UNICODE_ENVIRONMENT | (GetConsoleWindow() ? 0 : CREATE_NO_WINDOW);

  // Inside, the outer launcher's job holds the program already, and stops it
  // with the rest: a job of this one's would not nest under its UI limits.
  if (inside) {
    PROCESS_INFORMATION pi;
    if (!CreateProcessW(NULL, command, NULL, NULL, TRUE, flags & ~CREATE_SUSPENDED, NULL, NULL, &si, &pi))
      fail("CreateProcess");
    CloseHandle(pi.hThread);
    WaitForSingleObject(pi.hProcess, INFINITE);
    DWORD code = FAILED_TO_START;
    GetExitCodeProcess(pi.hProcess, &code);
    return (int)code;
  }

  // This launcher closed to the confined programs, its job too, as Spaka's main process is (Q811).
  DWORD protected_err = protect(GetCurrentProcessId());
  if (protected_err) {
    SetLastError(protected_err);
    fail("protecting the launcher");
  }

  // Where the maker may not change it, the program names no object: it runs all the same.
  grant_named_objects(sid_of(own_sid));

  HANDLE job = CreateJobObjectW(NULL, NULL);
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits = {0};
  limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION;
  SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof limits);
  JOBOBJECT_BASIC_UI_RESTRICTIONS ui = {JOB_OBJECT_UILIMIT_HANDLES | JOB_OBJECT_UILIMIT_READCLIPBOARD |
                                        JOB_OBJECT_UILIMIT_WRITECLIPBOARD | JOB_OBJECT_UILIMIT_SYSTEMPARAMETERS |
                                        JOB_OBJECT_UILIMIT_DISPLAYSETTINGS | JOB_OBJECT_UILIMIT_GLOBALATOMS |
                                        JOB_OBJECT_UILIMIT_DESKTOP | JOB_OBJECT_UILIMIT_EXITWINDOWS};
  SetInformationJobObject(job, JobObjectBasicUIRestrictions, &ui, sizeof ui);

  PROCESS_INFORMATION pi;
  if (!CreateProcessAsUserW(restricted_token(), NULL, command, NULL, NULL, TRUE, flags, NULL, NULL, &si, &pi))
    fail("CreateProcess");
  if (!AssignProcessToJobObject(job, pi.hProcess)) {
    TerminateProcess(pi.hProcess, FAILED_TO_START);
    fail("AssignProcessToJobObject");
  }
  ResumeThread(pi.hThread);
  CloseHandle(pi.hThread);
  WaitForSingleObject(pi.hProcess, INFINITE);
  DWORD code = FAILED_TO_START;
  GetExitCodeProcess(pi.hProcess, &code);
  return (int)code;
}
