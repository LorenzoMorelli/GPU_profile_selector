import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Util from 'resource:///org/gnome/shell/misc/util.js';

export const EXTENSION_ICON_FILE_NAME = '/img/icon.png';

export const GPU_PROFILE_INTEGRATED = "integrated";
export const GPU_PROFILE_HYBRID = "hybrid";
export const GPU_PROFILE_NVIDIA = "nvidia";
export const GPU_PROFILE_UNKNOWN = "unknown";

// TODO: make adjustable from the extension settings menu
const RTD3_MODE = 2;

// System locations checked before user PATH so pkexec finds /usr/local/bin installs safely.
const ENVYCONTROL_PATHS = [
    '/usr/bin/envycontrol',
    '/usr/local/bin/envycontrol',
    '/usr/sbin/envycontrol',
    '/usr/local/sbin/envycontrol',
    '/run/current-system/sw/bin/envycontrol',
];

function _getEnvyControlPath() {
    for (const path of ENVYCONTROL_PATHS) {
        if (GLib.file_test(path, GLib.FileTest.IS_EXECUTABLE)) {
            return path;
        }
    }
    return GLib.find_program_in_path('envycontrol');
}

export function getCurrentProfile() {
    const envycontrolPath = _getEnvyControlPath();
    if (!envycontrolPath) {
        return GPU_PROFILE_UNKNOWN;
    }

    try {
        const [success, stdout, _stderr, exitCode] = GLib.spawn_sync(
            null,
            [envycontrolPath, '--query'],
            null,
            GLib.SpawnFlags.DEFAULT,
            null
        );

        if (success && exitCode === 0) {
            const textDecoder = new TextDecoder();
            const profileString = textDecoder.decode(stdout).trim().toLowerCase();

            if (profileString === GPU_PROFILE_INTEGRATED ||
                profileString === GPU_PROFILE_HYBRID ||
                profileString === GPU_PROFILE_NVIDIA) {
                return profileString;
            }
        }

        // If the command failed or returned an unexpected profile
        return GPU_PROFILE_UNKNOWN;
    } catch (e) {
        // If there was an error running the command
        return GPU_PROFILE_UNKNOWN;
    }
}

export function capitalizeFirstLetter(string) {
    return string.charAt(0).toUpperCase() + string.slice(1);
}

export function switchIntegrated(onComplete = null) {
    _execSwitch(GPU_PROFILE_INTEGRATED, [], onComplete);
}

export function switchHybrid(all_settings, onComplete = null) {
    const args = [];
    if (all_settings.get_boolean("rtd3")) {
        args.push('--rtd3', String(RTD3_MODE));
    }
    _execSwitch(GPU_PROFILE_HYBRID, args, onComplete);
}

export function switchNvidia(all_settings, onComplete = null) {
    const args = [];
    if (all_settings.get_boolean("force-composition-pipeline")) {
        args.push('--force-comp');
    }
    if (all_settings.get_boolean("coolbits")) {
        args.push('--coolbits');
    }
    _execSwitch(GPU_PROFILE_NVIDIA, args, onComplete);
}

export function requestReboot() {
    Util.spawn(['gnome-session-quit', '--reboot']);
}

function _execSwitch(profile, args, onComplete) {
    const envycontrolPath = _getEnvyControlPath();
    if (!envycontrolPath) {
        console.error('[GPU Profile Selector] envycontrol executable not found in PATH.');
        if (typeof onComplete === 'function') {
            onComplete();
        }
        return;
    }

    try {
        const proc = Gio.Subprocess.new(
            ['pkexec', envycontrolPath, '-s', profile, ...args],
            Gio.SubprocessFlags.NONE
        );

        proc.wait_async(null, () => {
            if (typeof onComplete === 'function') {
                onComplete();
            }
        });
    } catch (e) {
        console.error(`[GPU Profile Selector] Failed to execute pkexec: ${e}`);
        if (typeof onComplete === 'function') {
            onComplete();
        }
    }
}
