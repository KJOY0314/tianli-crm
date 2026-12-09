// 短信发送：配了阿里云就真发，没配就写本机日志（开发模式），不影响流程跑通。
// 阿里云短信走 RPC 签名（HMAC-SHA1），不额外引 SDK。
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

const KEY = process.env.ALIYUN_SMS_KEY || '';
const SECRET = process.env.ALIYUN_SMS_SECRET || '';
const SIGN = process.env.ALIYUN_SMS_SIGN || '';
const TEMPLATE = process.env.ALIYUN_SMS_TEMPLATE || '';
const DEV_LOG = process.env.SMS_DEV_LOG || '/var/log/crm-sms.log';

const enabled = !!(KEY && SECRET && SIGN && TEMPLATE);

function pct(s) {
  return encodeURIComponent(String(s)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

function rpcSign(params, secret) {
  const q = Object.keys(params).sort().map((k) => pct(k) + '=' + pct(params[k])).join('&');
  const str = 'GET&' + pct('/') + '&' + pct(q);
  return crypto.createHmac('sha1', secret + '&').update(str).digest('base64');
}

function aliyunSend(phone, code) {
  return new Promise((resolve, reject) => {
    const p = {
      AccessKeyId: KEY,
      Action: 'SendSms',
      Format: 'JSON',
      PhoneNumbers: phone,
      RegionId: 'cn-hangzhou',
      SignName: SIGN,
      SignatureMethod: 'HMAC-SHA1',
      SignatureNonce: crypto.randomUUID(),
      SignatureVersion: '1.0',
      TemplateCode: TEMPLATE,
      TemplateParam: JSON.stringify({ code }),
      Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      Version: '2017-05-25',
    };
    p.Signature = rpcSign(p, SECRET);
    const qs = Object.keys(p).sort().map((k) => pct(k) + '=' + pct(p[k])).join('&');
    const req = https.get('https://dysmsapi.aliyuncs.com/?' + qs, { timeout: 8000 }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        try {
          const j = JSON.parse(body);
          if (j.Code === 'OK') return resolve({ ok: true });
          reject(new Error('短信接口返回：' + (j.Message || j.Code)));
        } catch (e) {
          reject(new Error('短信接口响应无法解析'));
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('短信接口超时')));
    req.on('error', reject);
  });
}

// 返回 { dev:true } 表示只是开发模式（未真发），调用方可据此提示
async function sendCode(phone, code, extra = {}) {
  if (enabled) {
    await aliyunSend(phone, code);
    return { dev: false };
  }
  const line = `${new Date().toISOString()} ${phone} code=${code} ip=${extra.ip || '-'}\n`;
  try { fs.appendFileSync(DEV_LOG, line); } catch (e) { /* 日志写不了不影响 */ }
  console.log('[sms-dev]', line.trim());
  return { dev: true };
}

module.exports = { sendCode, smsEnabled: enabled };
