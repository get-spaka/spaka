/*
 * Starts bubblewrap for Spaka (ADR 0025):
 *
 *   spaka-sandbox <descriptors> <filter> <bwrap> <its arguments...>
 *
 * It closes every descriptor but the first <descriptors>: Electron leaves
 * dozens of its own open to the programs it starts, files of the maker's data
 * and sockets among them, which no mount nor filter takes back. Then it opens
 * the seccomp filter on descriptor 9, which the arguments name (--seccomp 9),
 * and becomes bubblewrap.
 *
 * Named bash, it is the shell of Claude's binary, which starts it as any bash
 * (-c -l 'a command'). What to start instead, the filter, bubblewrap and its
 * arguments up to the real bash, is in the file SPAKA_SANDBOX_ARGS names, each
 * ended by a zero byte, written by Spaka before each command; the arguments
 * given follow, but -l: the sandbox has no profile of the maker's to read, and
 * the system's would put its own PATH in place of Spaka's. Without that file
 * nothing starts.
 *
 * Linked statically, as bubblewrap is: it starts outside the sandbox with the
 * confined program's environment, where a dynamic linker would obey
 * LD_PRELOAD.
 */
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <unistd.h>

#define FILTER_FD 9

static int
fail (const char *what)
{
  fprintf (stderr, "spaka-sandbox: %s: %s\n", what, strerror (errno));
  return 126;
}

/* Closes every descriptor from `kept` on, opens the filter, and becomes argv[0]. */
static int
confine (unsigned int kept, const char *filter_file, char **argv)
{
  if (syscall (SYS_close_range, kept, UINT_MAX, 0) != 0)
    return fail ("close_range");
  int filter = open (filter_file, O_RDONLY | O_CLOEXEC);
  if (filter < 0)
    return fail (filter_file);
  if (filter == FILTER_FD ? fcntl (filter, F_SETFD, 0) < 0 : dup2 (filter, FILTER_FD) < 0)
    return fail ("the filter");
  execv (argv[0], argv);
  return fail (argv[0]);
}

/* A whole file, a zero byte after it. */
static char *
whole (const char *path, size_t *size)
{
  int fd = open (path, O_RDONLY | O_CLOEXEC);
  struct stat info;
  if (fd < 0 || fstat (fd, &info) != 0)
    return NULL;
  char *text = calloc (1, (size_t) info.st_size + 1);
  size_t read_so_far = 0;
  while (text && read_so_far < (size_t) info.st_size)
    {
      ssize_t n = read (fd, text + read_so_far, (size_t) info.st_size - read_so_far);
      if (n < 0 && errno == EINTR)
        continue;
      if (n <= 0)
        {
          errno = n ? errno : EIO;
          return NULL;
        }
      read_so_far += (size_t) n;
    }
  close (fd);
  *size = read_so_far;
  return text;
}

/* Claude's shell: see above. */
static int
shell (int argc, char **argv)
{
  const char *path = getenv ("SPAKA_SANDBOX_ARGS");
  size_t size = 0;
  if (!path)
    {
      errno = EINVAL;
      return fail ("SPAKA_SANDBOX_ARGS");
    }
  char *text = whole (path, &size);
  if (!text)
    return fail (path);
  size_t count = 0;
  for (size_t i = 0; i < size; i++)
    count += text[i] == 0;
  /* The filter, a program, and one argument at least; whole to its last byte. */
  if (count < 3 || text[size - 1] != 0)
    {
      errno = EINVAL;
      return fail (path);
    }
  char **all = calloc (count + (size_t) argc + 1, sizeof *all);
  if (!all)
    return fail ("memory");
  size_t n = 0;
  for (char *at = text; at < text + size; at += strlen (at) + 1)
    all[n++] = at;
  int options = 1;
  for (int i = 1; i < argc; i++)
    {
      if (options && argv[i][0] != '-')
        options = 0;
      if (options && strcmp (argv[i], "-l") == 0)
        continue;
      all[n++] = argv[i];
    }
  return confine (3, all[0], all + 1);
}

int
main (int argc, char **argv)
{
  const char *slash = argc ? strrchr (argv[0], '/') : NULL;
  if (argc && strcmp (slash ? slash + 1 : argv[0], "bash") == 0)
    return shell (argc, argv);
  if (argc < 4)
    {
      errno = EINVAL;
      return fail ("arguments");
    }
  char *end;
  long kept = strtol (argv[1], &end, 10);
  if (*end || kept < 3 || kept > FILTER_FD)
    {
      errno = EINVAL;
      return fail ("descriptors");
    }
  return confine ((unsigned int) kept, argv[2], argv + 3);
}
