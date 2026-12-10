#!/usr/bin/env python3
"""只读盘点阿里云账号资源，输出一行一条，便于粘贴进文档。"""
import json
import subprocess


def q(*args):
    r = subprocess.run(["aliyun"] + list(args), capture_output=True, text=True)
    try:
        return json.loads(r.stdout)
    except Exception:
        return {"_err": (r.stdout or r.stderr)[:150]}


REGIONS = [
    "cn-beijing", "cn-zhangjiakou", "cn-hangzhou", "cn-shanghai",
    "cn-shenzhen", "cn-guangzhou", "cn-chengdu", "cn-qingdao",
    "cn-wulanchabu", "cn-hongkong",
]

for reg in REGIONS:
    d = q("ecs", "DescribeInstances", "--RegionId", reg, "--PageSize", "100")
    for i in d.get("Instances", {}).get("Instance", []):
        pub = (i.get("PublicIpAddress") or {}).get("IpAddress") or []
        eip = (i.get("EipAddress") or {}).get("IpAddress", "")
        vpc = i.get("VpcAttributes") or {}
        print("ECS | {r} | {id} | {name} | {st} | {spec} | {zone} | 到期 {exp} | 公网 {ip} | 内网 {pri}".format(
            r=reg, id=i["InstanceId"], name=i["InstanceName"], st=i["Status"],
            spec=i["InstanceType"], zone=i["ZoneId"],
            exp=(i.get("ExpiredTime") or "")[:10],
            ip=(pub[0] if pub else eip) or "-",
            pri=(vpc.get("PrivateIpAddress") or {}).get("IpAddress") or "-",
        ))

for reg in ("cn-beijing",):
    sn = q("ecs", "DescribeSnapshots", "--RegionId", reg, "--PageSize", "100")
    print("SNAPSHOT_COUNT |", reg, "|", len(sn.get("Snapshots", {}).get("Snapshot", [])))
    im = q("ecs", "DescribeImages", "--RegionId", reg, "--ImageOwnerAlias", "self", "--PageSize", "50")
    print("IMAGE_COUNT |", reg, "|", len(im.get("Images", {}).get("Image", [])))
    sg = q("ecs", "DescribeSecurityGroups", "--RegionId", reg, "--PageSize", "50")
    for g in sg.get("SecurityGroups", {}).get("SecurityGroup", []):
        print("SECGROUP |", g.get("SecurityGroupId"), "|", g.get("SecurityGroupName"), "|", g.get("VpcId"))

dn = q("alidns", "DescribeDomains", "--PageSize", "100")
for x in dn.get("Domains", {}).get("Domain", []):
    print("DNS |", x.get("DomainName"), "| 记录数", x.get("RecordCount"), "| 实例", x.get("InstanceId"))

dm = q("domain", "QueryDomainList", "--PageSize", "100", "--EndTime", "2028-01-01 00:00:00", "--StartTime", "2020-01-01 00:00:00")
for x in dm.get("Data", {}).get("Domain", []):
    print("DOMAIN |", x.get("DomainName"), "| 到期", (x.get("ExpirationDate") or "")[:10])

for name, args, key in (
    ("EIP", ("vpc", "DescribeEipAddresses", "--RegionId", "cn-beijing", "--PageSize", "50"), "EipAddresses"),
    ("SLB", ("slb", "DescribeLoadBalancers", "--RegionId", "cn-beijing", "--PageSize", "50"), "LoadBalancers"),
    ("RDS", ("rds", "DescribeDBInstances", "--RegionId", "cn-beijing", "--PageSize", "50"), "Items"),
):
    d = q(*args)
    inner = d.get(key, {})
    items = inner.get("EipAddress") or inner.get("LoadBalancer") or inner.get("DBInstance") or []
    print("COUNT |", name, "|", len(items))

b = q("bssopenapi", "QueryAccountBalance")
print("BALANCE |", b.get("Data", {}).get("AvailableAmount"), b.get("Data", {}).get("Currency"))
