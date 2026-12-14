/*
 * What bubblewrap takes from libcap, so that it builds with zig alone, linked
 * statically: the kernel's two calls, and the capabilities by name, which
 * Spaka never asks for (it drops them all: --cap-drop ALL).
 */
#pragma once

#include <linux/capability.h>
#include <sys/syscall.h>
#include <unistd.h>

typedef int cap_value_t;

static inline int
capset (cap_user_header_t header, const cap_user_data_t data)
{
  return syscall (SYS_capset, header, data);
}

static inline int
capget (cap_user_header_t header, cap_user_data_t data)
{
  return syscall (SYS_capget, header, data);
}

static inline int
cap_from_name (const char *name, cap_value_t *value)
{
  (void) name;
  (void) value;
  return -1;
}
