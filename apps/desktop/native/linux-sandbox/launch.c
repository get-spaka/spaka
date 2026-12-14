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
#include <sys/syscall.h>
#include <unistd.h>

#define FILTER_FD 9

static int
fail (const char *what)
{
  fprintf (stderr, "spaka-sandbox: %s: %s\n", what, strerror (errno));
  return 126;
}

int
main (int argc, char **argv)
{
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
  if (syscall (SYS_close_range, (unsigned int) kept, UINT_MAX, 0) != 0)
    return fail ("close_range");
  int filter = open (argv[2], O_RDONLY | O_CLOEXEC);
  if (filter < 0)
    return fail (argv[2]);
  if (filter == FILTER_FD ? fcntl (filter, F_SETFD, 0) < 0 : dup2 (filter, FILTER_FD) < 0)
    return fail ("the filter");
  execv (argv[3], argv + 3);
  return fail (argv[3]);
}
