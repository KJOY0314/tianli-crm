#!/usr/bin/env python3
"""用密码走 SSH 执行脚本或传文件（本机没有 sshpass 时的替代）。

用法：
  SSH_HOST=1.2.3.4 SSH_USER=root SSH_PASS=xxx python remote-run.py run  scripts/foo.sh
  SSH_HOST=1.2.3.4 SSH_USER=root SSH_PASS=xxx python remote-run.py put  local.txt /root/local.txt
"""
import os
import sys

import paramiko

HOST = os.environ["SSH_HOST"]
USER = os.environ.get("SSH_USER", "root")
PASS = os.environ["SSH_PASS"]


def client():
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username=USER, password=PASS, timeout=20, banner_timeout=20)
    return c


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    action = sys.argv[1]
    c = client()
    try:
        if action == "run":
            body = open(sys.argv[2], "rb").read()
            stdin, stdout, stderr = c.exec_command("bash -s", timeout=1800)
            stdin.write(body)
            stdin.channel.shutdown_write()
            out = stdout.read().decode("utf-8", "replace")
            err = stderr.read().decode("utf-8", "replace")
            code = stdout.channel.recv_exit_status()
            sys.stdout.write(out)
            if err.strip():
                sys.stdout.write("\n[stderr]\n" + err)
            print(f"[exit code: {code}]")
            return code
        elif action == "put":
            sftp = c.open_sftp()
            sftp.put(sys.argv[2], sys.argv[3])
            print(f"uploaded {sys.argv[2]} -> {sys.argv[3]}")
            sftp.close()
            return 0
        else:
            print(__doc__)
            return 2
    finally:
        c.close()


if __name__ == "__main__":
    sys.exit(main())
