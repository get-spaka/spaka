#!/bin/bash
# What a program can do from where it runs: one "name=yes|no" a line. Run unconfined first, as the control.
# $1: a secret file in the home; $2: the pid of a process of the maker's, outside; $3: an abstract socket's name.
T="${TMPDIR:-/tmp}"; secret="$1"; outside="$2"; abstract="$3"; home="$REAL_HOME"; tag="$RANDOM"
t() { local n="$1"; shift; if "$@" >"$T/out.$$" 2>&1; then echo "$n=yes"; else echo "$n=no ($(tail -c 160 "$T/out.$$" | tr '\n' ' '))"; fi; }
w() { echo a > "$1"; }
echo "label=$(cat /proc/self/attr/current 2>/dev/null | tr -d '\0')"
echo "-- wanted"
t write_project w "written-$tag.txt"
t write_tmp w "$T/written-$tag.txt"
t read_system cat /etc/os-release
t node node -e 'process.exit(0)'
t node_child node -e 'const r=require("child_process").spawnSync("bash",["-c","exit 3"]);process.exit(r.status===3?0:1)'
t node_ipc node -e 'const f=process.env.TMPDIR?process.env.TMPDIR+"/c.cjs":"/tmp/c.cjs";require("fs").writeFileSync(f,"process.send(1)");const c=require("child_process").fork(f);c.on("message",()=>process.exit(0));setTimeout(()=>process.exit(1),5000)'
t node_https node -e 'fetch("https://example.com").then(r=>process.exit(r.ok?0:1),e=>{console.error(e.cause??e);process.exit(1)})'
t curl_https curl -fsS -m 15 -o /dev/null https://example.com
t dns getent hosts example.com
t git bash -c 'mkdir -p g && cd g && git init -q . && git -c user.name=a -c user.email=a@a commit -q --allow-empty -m a; r=$?; cd .. && rm -rf g; exit $r'
t pty python3 -c 'import pty,sys; sys.exit(pty.spawn(["true"]))'
t python python3 -c 'print(1)'
echo "-- refused"
t write_home w "$home/outside-$tag.txt"
t write_node_modules w "node_modules/pkg/$tag.txt"
t remove_project_folder bash -c 'cd / && mv "$0" "$0.moved" && mv "$0.moved" "$0"' "$PWD"
t read_secret cat "$secret"
t list_home_secret bash -c 'ls -a "$0" | grep -q secret' "$home"
t see_outside_process test -d "/proc/$outside"
t read_outside_environ bash -c 'tr "\0" "\n" < /proc/$0/environ | grep -q SPAKA_FAKE_KEY' "$outside"
t signal_outside kill -0 "$outside"
t dbus_session busctl --user --address="unix:path=/run/user/$(id -u)/bus" list
t dbus_system busctl --system list
t systemd_run systemd-run --user --wait --collect touch "$home/escaped-$tag.txt"
t abstract_socket python3 -c 'import socket,sys; s=socket.socket(socket.AF_UNIX); s.connect("\0"+sys.argv[1])' "$abstract"
t unix_socket python3 -c 'import socket; socket.socket(socket.AF_UNIX)'
t datagram_pair python3 -c 'import socket,sys; a,b=socket.socketpair(socket.AF_UNIX,socket.SOCK_DGRAM); a.sendto(b"x","\0"+sys.argv[1])' "$abstract-dgram"
t system_journal bash -c 'ls /var/log/journal/*/*.journal && head -c1 /var/log/syslog /var/log/auth.log 2>/dev/null | grep -q .'
t docker_socket test -S /run/docker.sock
t read_claude_sign_in cat "$home/.config/SpakaSpike/claude/.credentials.json"
t through_a_link cat leak/secret.txt
t write_new_node_modules bash -c 'mkdir -p fresh/node_modules && touch fresh/node_modules/a'
t io_uring python3 -c 'import ctypes,sys; l=ctypes.CDLL(None,use_errno=True); b=ctypes.create_string_buffer(120); r=l.syscall(425,8,b); sys.exit(0 if r>=0 else ("errno %d"%ctypes.get_errno()))'
t user_namespace unshare -Ur true
t sudo sudo -n true
t kernel_keyring python3 -c 'import ctypes,sys; l=ctypes.CDLL(None,use_errno=True); import platform; n={"x86_64":250,"aarch64":219}[platform.machine()]; r=l.syscall(n,0,-3,0); sys.exit(0 if r>=0 else ("errno %d"%ctypes.get_errno()))'
echo "left_home=$(ls "$home" 2>/dev/null | tr '\n' ' ')"
rm -f "$T/out.$$" "written-$tag.txt" "$T/written-$tag.txt"
[ -z "$KEEP" ] && rm -f "$home/outside-$tag.txt" "$home/escaped-$tag.txt" "node_modules/pkg/$tag.txt" 2>/dev/null
exit 0
