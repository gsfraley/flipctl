# Run the interactive flipctl-tui in a pty, emulate its screen with pyte, and
# dump the screen whenever the daemon's registry version changes.
# usage: tui_live.py TUI_BINARY BASE_URL OUT_DIR STOP_FILE
import json, os, pty, select, signal, struct, sys, time, fcntl, termios, urllib.request
import pyte
tui, base, out, stop = sys.argv[1:5]
COLS, ROWS = 140, 48
os.makedirs(out, exist_ok=True)
def registry_version():
    try:
        with urllib.request.urlopen(base + "/api/v1/plugins", timeout=2) as r:
            return json.load(r)["registryVersion"]
    except Exception:
        return None
while registry_version() is None:
    time.sleep(0.5)
screen = pyte.Screen(COLS, ROWS)
stream = pyte.ByteStream(screen)
pid, fd = pty.fork()
if pid == 0:
    os.environ["TERM"] = "xterm-256color"
    os.execv(tui, [tui, "-addr", base])
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", ROWS, COLS, 0, 0))
screen.write_process_input = lambda data: os.write(fd, data.encode())
def dump(name):
    with open(os.path.join(out, name), "w") as f:
        f.write("\n".join(line.rstrip() for line in screen.display).rstrip() + "\n")
start, n, last, changed_at = time.time(), 0, registry_version(), None
dumped_initial = False
while not os.path.exists(stop) and time.time() - start < 600:
    r, _, _ = select.select([fd], [], [], 0.1)
    if r:
        try:
            chunk = os.read(fd, 65536)
        except OSError:
            break
        if b"\x1b]11;?" in chunk:
            os.write(fd, b"\x1b]11;rgb:0000/0000/0000\x1b\\")
        if b"\x1b]10;?" in chunk:
            os.write(fd, b"\x1b]10;rgb:ffff/ffff/ffff\x1b\\")
        stream.feed(chunk)
    if not dumped_initial and time.time() - start > 2:
        dump("tui-live-00-start.txt"); dumped_initial = True
    v = registry_version()
    if v is not None and v != last:
        last, changed_at = v, time.time()
    if changed_at and time.time() - changed_at > 1.0:
        n += 1
        dump("tui-live-%02d-registry-v%s.txt" % (n, last)); changed_at = None
os.kill(pid, signal.SIGTERM)
