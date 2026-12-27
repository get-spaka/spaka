#!/bin/bash
# Run by dpkg once Spaka's files are gone. From electron-builder's after-remove.tpl (scripts/deb.test.ts says when
# it changes), but for an upgrade, which runs this too, from the version that leaves: nothing is undone then.
# electron-builder's unloads the AppArmor profile, and the running Spaka does not get it back: its agent's next
# command would be refused until a restart (docs/spikes/linux-sandbox.md).
case "$1" in
    remove | purge) ;;
    *) exit 0 ;;
esac

# The path is the registered program's, not the link's.
if type update-alternatives >/dev/null 2>&1; then
    update-alternatives --remove '${executable}' '/opt/${sanitizedProductName}/${executable}' || true
else
    rm -f '/usr/bin/${executable}'
fi

APPARMOR_PROFILE='/etc/apparmor.d/${executable}'
if [ -f "$APPARMOR_PROFILE" ]; then
    # Unloaded before its file goes, which names the profiles; not in a chroot, whose kernel is another system's.
    if apparmor_status --enabled >/dev/null 2>&1 && hash apparmor_parser 2>/dev/null; then
        if ! { [ -x /usr/bin/ischroot ] && /usr/bin/ischroot; }; then
            apparmor_parser --remove "$APPARMOR_PROFILE" || true
        fi
    fi
    # With what the installation had AppArmor compile of it.
    rm -f "$APPARMOR_PROFILE" /var/cache/apparmor/*/'${executable}'
fi

# Spaka's apt repository: its source before the key it names.
rm -f '/etc/apt/sources.list.d/${executable}.sources' '/usr/share/keyrings/${executable}.asc'
