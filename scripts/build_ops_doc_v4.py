# -*- coding: utf-8 -*-
"""生成《天立 CRM 运维维保说明》v4.0（client-tech-doc 体例）
用法: python scripts/build_ops_doc_v4.py
输出: docs/交付/CRM运维维保说明-v4.docx
"""
import os
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.section import WD_SECTION
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

DOC_NO = "TLDL-CRM-OPS-2026-004"
VER = "v4.0"
DATE = "2026 年 12 月 11 日"

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.top_margin, sec.bottom_margin = Cm(2.8), Cm(2.4)
sec.left_margin, sec.right_margin = Cm(3.0), Cm(2.6)

st = doc.styles["Normal"]
st.font.name = "宋体"; st.font.size = Pt(10.5)
st.element.rPr.rFonts.set(qn("w:eastAsia"), "宋体")
st.paragraph_format.line_spacing = 1.5
st.paragraph_format.space_after = Pt(6)


def _font(run, name="宋体", size=10.5, bold=False):
    run.font.name = name
    run.font.size = Pt(size)
    run.bold = bold
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name)


def h(text, level=1):
    sizes = {1: 16, 2: 13, 3: 11.5}
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(18 if level == 1 else 12)
    p.paragraph_format.space_after = Pt(8)
    _font(p.add_run(text), "黑体", sizes[level], True)
    return p


def para(text, indent=True, size=10.5, bold=False, space_after=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    if indent:
        p.paragraph_format.first_line_indent = Pt(size * 2)
    _font(p.add_run(text), "宋体", size, bold)
    return p


def caption(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(3)
    _font(p.add_run(text), "黑体", 9.5, False)
    return p


def _border(t, sz=6):
    tblPr = t._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge, weight in (("top", 12), ("bottom", 12), ("insideH", 4)):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single"); el.set(qn("w:sz"), str(weight))
        el.set(qn("w:color"), "000000")
        borders.append(el)
    for edge in ("left", "right", "insideV"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "none"); el.set(qn("w:sz"), "0")
        borders.append(el)
    tblPr.append(borders)


def table(rows, widths, header=True, size=9.5, align_center=False):
    t = doc.add_table(rows=0, cols=len(widths))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    _border(t)
    for i, row in enumerate(rows):
        cells = t.add_row().cells
        for j, val in enumerate(row):
            cells[j].text = ""
            p = cells[j].paragraphs[0]
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.space_before = Pt(3)
            p.paragraph_format.line_spacing = 1.25
            if align_center and i > 0 and j == 0:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            run = p.add_run(str(val))
            _font(run, "宋体", size, bold=(header and i == 0))
    for i, row in enumerate(t.rows):
        trPr = row._tr.get_or_add_trPr()
        trPr.append(OxmlElement("w:cantSplit"))
        if header and i == 0:
            trPr.append(OxmlElement("w:tblHeader"))
    t.autofit = False
    layout = OxmlElement("w:tblLayout"); layout.set(qn("w:type"), "fixed")
    t._tbl.tblPr.append(layout)
    for j, w in enumerate(widths):
        t.columns[j].width = Cm(w)
        for row in t.rows:
            row.cells[j].width = Cm(w)
    return t


# ---------------- 页眉页脚 ----------------
hp = sec.header.paragraphs[0]
hp.alignment = WD_ALIGN_PARAGRAPH.CENTER
_font(hp.add_run("天津市天立独流老醋股份有限公司　|　经销商订货平台运维维保说明"), "宋体", 8.5)
hp.runs[0].font.color.rgb = RGBColor(0x59, 0x59, 0x59)

fp = sec.footer.paragraphs[0]
fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
_font(fp.add_run(f"{DOC_NO}　{VER}　第 "), "宋体", 8.5)
r = fp.add_run(); fld = OxmlElement("w:fldSimple"); fld.set(qn("w:instr"), "PAGE")
fp._p.append(fld)
_font(fp.add_run(" 页　共 "), "宋体", 8.5)
fld2 = OxmlElement("w:fldSimple"); fld2.set(qn("w:instr"), "NUMPAGES")
fp._p.append(fld2)
_font(fp.add_run(" 页"), "宋体", 8.5)

# ---------------- 封面 ----------------
for _ in range(3):
    doc.add_paragraph()
p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_after = Pt(4)
_font(p.add_run("天立独流经销商订货平台（CRM）"), "黑体", 20, True)
p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_after = Pt(28)
_font(p.add_run("运维维保说明"), "黑体", 20, True)

p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_after = Pt(2)
_font(p.add_run("甲方：天津市天立独流老醋股份有限公司"), "宋体", 11)
p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_after = Pt(2)
_font(p.add_run("乙方：北京佳创通程科技有限公司"), "宋体", 11)
p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_after = Pt(60)
_font(p.add_run(f"{VER}　　2026 年 12 月"), "宋体", 11)

# 修订记录
caption("修订记录")
table([
    ["版本", "日期", "说明"],
    ["v1.0", "2026-12-07", "首次编制"],
    ["v2.0", "2026-12-10", "补充双机主备、三层监控、恢复演练"],
    ["v3.0", "2026-12-11", "按标准技术文档体例改写"],
    [VER, "2026-12-11", "按甲方意见重写：明确阅读对象，精简承诺，改三线表"],
], [2.4, 3.2, 9.8], align_center=True)

doc.add_page_break()

# ---------------- 正文 ----------------
h("一、这份说明写给谁、怎么用")

para("写给三类人：甲方负责对接运维的人（看第二、三、六、七章）、日常使用系统的内勤与财务（看第五章）、以及日后接手的人（看第四、八、九章）。")

para("用法只有一句话：要查系统现在好不好、出问题多久能修、数据存多久、哪些事不包含在服务里，直接翻到对应那一章，不用通读。")

para("全篇只写已经做到的事。凡是写了频次和时间的，都能在服务器上查到对应的定时任务或日志；做不到的没有写进来。")

h("二、系统现状")

para(f"数据取自 2026 年 12 月 11 日的主服务器实测，不是估算。")

caption("表 2-1　系统当前状态")
table([
    ["项目", "实际情况"],
    ["使用范围", "内部业务系统：客户档案、商品与价格、下单、库存、应收账款；订货端供业务员与经销商使用"],
    ["数据量", "客户 985 家（全部来自 ERP 客商档案）、商品 489 个、库存记录 127 条、订单 41 张、订单明细 352 条"],
    ["数据库", "全表合计 7,615 行，占用 13 MB；上传文件 8.2 MB（订单照片、回单等）"],
    ["部署方式", "两台云服务器同地域同可用区，一台对外服务，一台实时同步，数据库端口不对公网开放"],
    ["访问地址", "业务系统 https://tianlidl.cn/app/；运维状态页 https://tianlidl.cn/ops/"],
    ["域名与证书", "tianlidl.cn，证书有效期至 2027 年 3 月 2 日，到期前由服务器自动续期"],
    ["备案", "津 ICP 备 2026017955 号-2，主体变更审核中，审核期间访问不受影响"],
], [3.4, 12.0])

para("能做的：客户与商品档案维护、下单与订单流转、库存出入、对账与返利、售后工单、公告与拜访记录。")
para("做不到的：不支持在线支付、不与财务软件直连、不提供手机端 App（用浏览器访问，手机可用但表格需左右滑）。这三项如需，按第八章另行报价。")

h("三、合同对得上的交付物")

para("按合同第五条逐项交付、逐项验收。下表左列是合同里的交付物名称，右列是对应的验收动作，每一条都能在甲方现有环境里当场做完。")

caption("表 3-1　交付物与验收方式")
table([
    ["交付物", "包含什么", "怎么验收"],
    ["需求与设计", "功能清单、业务流程、角色与权限说明", "按确认版本逐项核对，标注已完成与待完成"],
    ["完整源码", "后台管理端、订货端、服务端源码，以及 Git 仓库、依赖锁定文件、数据库初始化脚本", "从交付仓库重新拉取代码，按文档完成构建并运行"],
    ["部署与发布资料", "环境说明、部署步骤、回滚方法、数据备份与恢复说明", "由甲方人员按文档完成一次测试环境部署"],
    ["账号与资源", "域名、云服务器、对象存储的归属与续费清单", "甲方用自己的账号登录，核对管理员权限与资源归属"],
    ["测试与验收记录", "核心流程测试结果、已知问题、未接通能力说明", "用约定账号走通下单、库存、对账三条主流程"],
    ["运维与售后", "本文档、后台操作手册、常见故障处理", "由内勤独立完成一次日常操作，例如新增商品、处理订单、导出数据"],
], [3.0, 7.6, 5.0])

h("四、系统自己做的事")

para("下列事项由服务器按定时任务执行，不需要人值守，也不占用维保工时。执行结果汇总在状态页，随时可查。")

caption("表 4-1　自动执行的运维任务")
table([
    ["项目", "执行时刻", "做什么", "保留"],
    ["每日备份", "每天 03:00", "数据库、上传文件、站点程序与配置（含 nginx、服务配置）", "本机 14 天"],
    ["异地备份", "每天 04:34", "上述备份同步到对象存储", "云端 30 天"],
    ["本机恢复验证", "每月 1 日 04:00", "用最新备份还原到临时库，比对条数", "日志长期留存"],
    ["云端恢复演练", "每月 1 日 04:20", "从对象存储下载备份并恢复，验证异地副本可用", "日志长期留存"],
    ["月度快照", "每月 1 日 03:00 生成、05:30 上传", "单独留一份当月数据库快照", "本机与云端各 760 天"],
    ["季度巡检报告", "每季度首日 05:00", "汇总当季数据、备份、告警与异常", "长期留存"],
    ["状态页刷新", "每 10 分钟", "更新概览、月报、日志、备份四页", "实时"],
], [3.0, 4.0, 6.6, 2.6])

para("状态页地址 https://tianlidl.cn/ops/ ，账号 tianli。打开即为最新状态，不需要服务方在线。")

h("五、人要做的事")

h("5.1　每月（四项，约半小时）", 2)
para("一、打开状态页「备份」页，确认最近 30 天的备份每天都齐、校验全部通过。")
para("二、看「概览」页有没有黄色提示，有就点进去看是哪一项，把截图发到项目群。")
para("三、抽查一份订单，确认客户下的单在内勤端能看到、状态能推进。")
para("四、看「月报」页，本月数据与上月对比有无异常增减。")

h("5.2　每季度（两项，约一小时）", 2)
para("一、读季度巡检报告，确认数据量、备份、告警三项无异常。")
para("二、核对一次账号清单，离职人员账号及时停用。")

h("5.3　贵司怎么看", 2)
para("浏览器打开 https://tianlidl.cn/ops/ ，输入账号密码登录，浏览器会记住登录状态，建议加入收藏夹。账号 tianli，密码由服务方在交付时单独提供，请勿转发到业务群。")

h("六、出问题怎么办")

para("报障走项目微信群，附三样东西：哪个功能、什么时候、看到什么现象（截图最好）。这条路同时满足合同 7.1 条的响应要求。")

caption("表 6-1　事件分级与响应")
table([
    ["级别", "什么情况", "响应时间", "恢复时间"],
    ["一级", "整站打不开、登录不了、下单报错影响全部用户", "2 小时内", "当日恢复"],
    ["二级", "单个模块不可用，或部分用户无法使用", "8 小时内（工作日）", "2 个工作日内"],
    ["三级", "显示异常、操作不便、数据疑问", "3 个工作日内答复", "纳入下个版本或另行约定"],
], [2.0, 7.4, 3.2, 3.0], align_center=True)

para("处理流程：先在状态页确认是整体故障还是单点问题 → 一级事件由服务方直接介入，必要时启用备库接管（切换脚本一分钟内完成，域名解析生效最多十分钟）→ 恢复后在群里说明原因与处理结果。")

h("6.1　安全事件", 2)
para("发现疑似数据泄露、账号被盗、页面被篡改，立即在群里发出，同时按四步处理：断开受影响账号 → 保存日志 → 判断影响范围 → 通知甲方负责人。不在群里讨论细节，不做自行删数据的处置。")

h("七、数据保留与归档")

caption("表 7-1　保留策略")
table([
    ["类型", "位置", "保留时长", "怎么取"],
    ["每日数据库备份", "本机 + 对象存储", "本机 14 天，云端 30 天", "服务方按需恢复，或甲方下载"],
    ["月度快照", "本机 + 对象存储", "760 天", "同上，用于追溯两年内任意月份"],
    ["上传文件", "本机 + 对象存储", "随备份同步", "直接取用"],
    ["业务数据", "数据库", "长期", "可在系统内导出 Excel"],
    ["操作日志与登录记录", "数据库", "长期", "状态页「日志」页可查近 30 天"],
], [3.6, 4.0, 4.0, 4.0])

para("两份备份分开存放，互为补充：每日备份用于回到 14 天内的任意一天，月度快照用于追溯到两年以前。")

h("八、服务范围与费用")

para("年费包含：现有功能的稳定运行、上述自动任务、月度与季度维护、按第六章响应故障、本文档所列的恢复能力。")

para("不包含（需要时单独约定工期与费用）：新增功能与界面改版、第三方系统对接、专项数据迁移、甲方自行改数据造成的修复、云资源与短信等第三方平台费用、甲方网络与终端设备问题、业务增长带来的扩容。")

para("费用：人员维护 2,000 元/年，云资源参考 2,800 元/年，合计 4,800 元/年，按合同第七条计。云资源实际支出以阿里云账单为准。")

h("九、附录：术语对照")

caption("表 9-1　文中出现的词")
table([
    ["文中说法", "意思"],
    ["主库 / 备库", "主库是正在对外服务的那台；备库实时复制主库的数据，主库坏了由它顶上"],
    ["恢复演练", "拿备份真的还原一次，确认备份能用，不是只看文件在不在"],
    ["快照", "整台服务器在某个时刻的完整副本，用于整机回滚"],
    ["对象存储", "云上的文件柜，备份放在这里，服务器坏了也不受影响"],
    ["RTO / 恢复时间", "从出事到系统重新可用，最长要多久"],
], [4.4, 11.0])

p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(24)
_font(p.add_run("（全文完。本文档所述配置与数据均以 2026 年 12 月 11 日实测为准。）"), "宋体", 9)

out = os.path.join("docs", "交付", "CRM运维维保说明-v4.docx")
os.makedirs(os.path.dirname(out), exist_ok=True)
doc.save(out)
print("saved", os.path.abspath(out))
