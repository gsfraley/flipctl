import os, pty, sys, time, select, struct, fcntl, termios, signal
# usage: ptyrun.py SECONDS OUTFILE cmd...  ; env PTY_KEYS="t:keys;t:keys" sends keys at times
secs = float(sys.argv[1]); out = open(sys.argv[2], 'wb'); cmd = sys.argv[3:]
keys = []
for part in filter(None, os.environ.get('PTY_KEYS', '').split(';')):
    t, k = part.split(':', 1); keys.append((float(t), k.encode().decode('unicode_escape').encode()))
pid, fd = pty.fork()
if pid == 0:
    os.environ['TERM'] = 'xterm-256color'
    os.execvp(cmd[0], cmd)
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 40, 100, 0, 0))
start = time.time()
while time.time() - start < secs:
    now = time.time() - start
    while keys and keys[0][0] <= now:
        os.write(fd, keys.pop(0)[1])
    r, _, _ = select.select([fd], [], [], 0.05)
    if r:
        try: chunk = os.read(fd, 65536)
        except OSError: break
        out.write(chunk)
        if b'\x1b]11;?' in chunk: os.write(fd, b'\x1b]11;rgb:0000/0000/0000\x1b\\')
        if b'\x1b]10;?' in chunk: os.write(fd, b'\x1b]10;rgb:ffff/ffff/ffff\x1b\\')
        if b'\x1b[6n' in chunk: os.write(fd, b'\x1b[1;1R')
os.kill(pid, signal.SIGTERM)
