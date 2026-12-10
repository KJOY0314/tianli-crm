#!/usr/bin/env python3
# 从库上的主动告警：站点不通 -> 发短信；恢复 -> 发短信。
# 依赖：仅标准库。配置读 /root/notify.env。
# 由 cron 每 2 分钟调一次；连续 2 次失败才发，避免抖动误报。
import base64
import hashlib
import hmac
import os
import time
import urllib.parse
import urllib.request
import uuid

ENV = "/root/notify.env"
STATE = "/root/notify.state"


def load_env(path):
    cfg = {}
    if not os.path.exists(path):
        return cfg
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            cfg[k.strip()] = v.strip().strip('"').strip("'")
    return cfg


def read_state():
    if not os.path.exists(STATE):
        return {"status": "OK", "fails": 0, "alerted": "0"}
    d = {"status": "OK", "fails": 0, "alerted": "0"}
    with open(STATE, encoding="utf-8") as f:
        for line in f:
            if "=" in line:
                k, v = line.strip().split("=", 1)
                d[k] = v
    try:
        d["fails"] = int(d["fails"])
    except (TypeError, ValueError):
        d["fails"] = 0
    return d


def write_state(d):
    with open(STATE, "w", encoding="utf-8") as f:
        f.write("status=%s\nfails=%s\nalerted=%s\n" % (d["status"], d["fails"], d["alerted"]))


def percent_encode(s):
    return urllib.parse.quote(str(s), safe="~")


def send_sms(cfg, text_name, text_time):
    """调阿里云 SendSms（RPC 签名 v1.0，HMAC-SHA1）。"""
    params = {
        "AccessKeyId": cfg["ALIYUN_AK_ID"],
        "Action": "SendSms",
        "Format": "JSON",
        "PhoneNumbers": cfg["SMS_PHONE"],
        "RegionId": "cn-hangzhou",
        "SignName": cfg["SMS_SIGN"],
        "SignatureMethod": "HMAC-SHA1",
        "SignatureNonce": uuid.uuid4().hex,
        "SignatureVersion": "1.0",
        "TemplateCode": cfg["SMS_TEMPLATE"],
        "TemplateParam": '{"name":"%s","time":"%s"}' % (text_name, text_time),
        "Timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "Version": "2017-05-25",
    }
    canonical = "&".join(
        "%s=%s" % (percent_encode(k), percent_encode(params[k])) for k in sorted(params)
    )
    string_to_sign = "GET&%2F&" + percent_encode(canonical)
    digest = hmac.new(
        (cfg["ALIYUN_AK_SECRET"] + "&").encode(), string_to_sign.encode(), hashlib.sha1
    ).digest()
    params["Signature"] = base64.b64encode(digest).decode()
    url = "https://dysmsapi.aliyuncs.com/?" + "&".join(
        "%s=%s" % (percent_encode(k), percent_encode(params[k])) for k in params
    )
    with urllib.request.urlopen(url, timeout=10) as resp:
        return resp.read().decode()


def site_ok(url):
    try:
        with urllib.request.urlopen(url, timeout=8) as resp:
            return resp.status < 500
    except Exception:
        return False


def main():
    cfg = load_env(ENV)
    url = cfg.get("SITE_URL", "https://tianlidl.cn/app/")
    state = read_state()
    ok = site_ok(url)

    if ok:
        if state["status"] == "DOWN" and state.get("alerted") == "1":
            if cfg.get("ALIYUN_AK_ID"):
                try:
                    send_sms(cfg, "天立订购平台", time.strftime("%m-%d %H:%M"))
                except Exception as e:  # 发不出去也要把状态改回来
                    print("恢复短信发送失败:", e)
        state["status"] = "OK"
        state["fails"] = 0
        state["alerted"] = "0"
        write_state(state)
        return

    state["fails"] += 1
    if state["fails"] >= 2 and state.get("alerted") != "1":
        if not cfg.get("ALIYUN_AK_ID"):
            print("站点不通，但还没配短信（缺 AK）")
        else:
            try:
                send_sms(cfg, "天立订购平台", time.strftime("%m-%d %H:%M"))
                state["alerted"] = "1"
            except Exception as e:
                print("告警短信发送失败:", e)
    state["status"] = "DOWN"
    write_state(state)
    print("站点不通，连续失败 %s 次" % state["fails"])


if __name__ == "__main__":
    main()
