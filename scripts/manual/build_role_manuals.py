# -*- coding: utf-8 -*-
"""按角色生成带截图与红框的说明书 docx。"""
import os, json
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

HERE = os.path.dirname(os.path.abspath(__file__))
OUTDIR = os.path.normpath(os.path.join(HERE, '..', '..', 'docs', '交付', '分角色说明书'))
os.makedirs(OUTDIR, exist_ok=True)
BODY, HEAD = '宋体', '黑体'
RED = RGBColor(0xCE, 0x20, 0x20)

ROLES = {
    'neiqin': dict(
        file='内勤使用说明-天立CRM', title='内勤：日常操作说明',
        who='内勤管客户、账号、价格、库存、订单、对账、售后和公告。这份说明按你每天会点到的顺序排。',
        sections=[
            ('01-dash', '一、登录后先看工作台',
             ['登录后默认停在这里。待审核、待发货、本月订单金额、客户数都在这一屏。',
              '数字不对时点数字进明细页，不要在汇总页找原因。']),
            ('02-cust', '二、客户：查、建、导入',
             ['左侧点「客户」。顶部可按名称、编码、联系人、手机号搜。',
              '① 新建客户：手填一条，适合零星新增。',
              '② 导入：搬 ERP 客商档案走这里。选「公司 ERP 客商基本档案」→ 选 Excel → 先点预检看问题清单 → 没问题再点确认写入。预检不写库，可以放心点。']),
            ('03-accounts', '三、客户账号：开号、发号、导表',
             ['① 批量生成账号：给还没有账号的客户一次建完，规则是 kh + 六位客户编号。生成后自动下载 CSV，就是发给客户的清单。',
              '② 导出用户信息表：全部账号一份表，交给内勤存档。',
              '每行右侧有「复制」，复制到的是「账号 / 初始密码 商户名」，直接粘到微信发给客户，记得提醒先改密码。']),
            ('04-prod', '四、产品：维护档案与图片',
             ['① 导入：产品主体来自 ERP 存货档案，从这里进来，与客户导入一样先预检。',
              '② 新增产品：只有零星新品才手工建，避免与 ERP 重复。图片填的是地址，不是上传文件。']),
            ('05-price', '五、价格：给客户单独定价',
             ['① 导入专属价：一次给多个客户设价，用表格导入最快。',
              '优先级是客户专属价 > 分组价 > 等级价 > 产品默认价。改完客户下次打开订货页就生效，不用重新登录。']),
            ('06-stock', '六、库存：看数、查流水、处理差异',
             ['① 库存流水：账实不符时先来这里，找到做错的那一笔，再用单据纠正，不要直接改数字。',
              '② 手工调整：只有盘点差异才用，必须填原因。',
              '③ 导入库存：从 ERP 同步库存用这个。取消订单产生的回补会出现在页面上方的「待确认回补」，确认后才加回库存。']),
            ('07-order', '七、订单：审单、改单、追状态',
             ['① 新增订单：客户打电话来下单时用，选客户 → 加商品 → 核对单价 → 保存。',
              '② 导入订单：批量录历史单或 ERP 单。',
              '订单四个状态：待审核 → 待发货 → 已发货 → 已签收。待审核归你审，发货归仓库，客户确认收货或你代点签收。标「缺货待产」的单可以先审再等生产。']),
            ('08-statement', '八、对账：出单、发客户',
             ['① 生成本期对账单：选客户和月份，系统汇总订单、退货、回款，算出期初与期末。',
              '② 导出 CSV：发给客户或存档。',
              '发之前确认订单已签收，未签收的不计入已确认金额。收款登记当前未启用，已收金额要人工核对。']),
            ('09-aftersale', '九、售后：受理、审核、完成',
             ['客户的报损、退货单从这里进来，状态从待审核开始。',
              '核实后点「审核」通过，处理完点「完成」，系统按结果生成库存流水与对账记录；不符合政策的点「驳回」并写原因。']),
            ('10-announce', '十、公告：发给客户的通知',
             ['① 新建公告：填标题、内容、有效期，保存后是草稿。',
              '点「发布」客户才看得到；过期或撤下点「下线」，记录保留。发之前用客户账号看一眼排版。']),
        ]),
    'ywy': dict(
        file='业务员使用说明-天立CRM', title='业务员：日常操作说明',
        who='业务员管自己片区的客户、代下单、查库存、报售后、记录拜访。看到的客户只有你自己名下那些。',
        sections=[
            ('01-dash', '一、工作台',
             ['登录后先看这一屏：待审核、待发货、本月订单金额。你关注的是自己名下的单。']),
            ('02-cust', '二、我的客户',
             ['顶部可按名称、编码、联系人、手机号搜。列表显示客户等级、累计订货额。',
              '客户等级按累计订货额自动算：满 5 万 A、满 1 万 B、有单不足 1 万 C。取消的单不计入。',
              '点客户名字进详情，能看到基本信息、订单、对账、账号四块。']),
            ('03-order', '三、订单：代客户下单',
             ['① 新增订单：选客户 → 加商品、填数量 → 核对单价 → 保存。单价系统带出的是这个客户命中的价格。',
              '② 导入订单：一次录多张单时用。',
              '提交后订单进待审核，由内勤审核。标「缺货待产」表示库存不够，可以先跟客户确认交期。']),
            ('04-visit', '四、拜访：到场打卡留痕',
             ['① 自动定位：到客户门口点这个，系统记录位置。',
              '② 拍照：拍门头或陈列，图片随记录保存。',
              '③ 确认打卡：提交本次拜访。',
              '页面下方可以「新增拜访计划」，提前排下周要跑的客户。拜访记录只做过程留痕，不参与提成计算。']),
            ('05-stock', '五、库存：下单前看有没有货',
             ['① 库存流水：想知道某个商品最近进出情况，从这里查。',
              '库存不足也能下单，但要提前跟客户说明交期。没初始化库存的商品不能下单，需要内勤先初始化。']),
        ]),
    'cang': dict(
        file='仓储使用说明-天立CRM', title='仓库：日常操作说明',
        who='仓库管发货、库存和售后的实物处理。看到的是订单、库存、售后三块。',
        sections=[
            ('01-order', '一、订单：发货',
             ['进「订单」，筛状态为待发货的单。',
              '点开单据核对商品与数量，实物备好后点「发货」，系统扣减库存并生成流水。',
              '发错货不要改订单，走售后流程保留原单。']),
            ('02-stock', '二、库存：看数、查流水、盘点',
             ['① 库存总览：每个商品的库存数量、安全库存、可售数量。',
              '② 手工调整：只用于盘点差异，必须填原因，系统留痕。',
              '③ 预警：低于安全库存的商品列在这里，及时告诉内勤安排生产或补货。',
              '账实不符先查库存流水，找到错的那一笔再用单据纠正。']),
            ('03-aftersale', '三、售后：收退货',
             ['客户的报损、退货单进这里，先看原因、涉及商品与数量。',
              '实物收到后核对，点「完成」，库存按处理结果回补；有异议点「驳回」写原因。']),
        ]),
    'cw': dict(
        file='财务使用说明-天立CRM', title='财务：日常操作说明',
        who='财务管对账、返利、订单金额与库存成本。这份说明按每月结账的顺序排。',
        sections=[
            ('01-statement', '一、对账：出单、确认、导出',
             ['① 生成本期对账单：选客户和月份，系统汇总订单、退货、回款。',
              '② 导出 CSV：发客户或归档。',
              '对账单生成后是待确认，核对无误再确认。发之前确认订单已签收。']),
            ('02-rebate', '二、返利：政策与台账',
             ['① 新增政策：填名称、分组、周期、基数、下限和上限，超过上限按上限算。',
              '② 台账：看每家客户累计计提、已兑现、未兑现。',
              '③ 计算：按政策跑一遍计提。返利金额不自动进对账单，需要人工核对后处理。']),
            ('03-order', '三、订单：核金额',
             ['按状态和日期筛单，核对金额、结算方式与商品明细。',
              '对不上的单先看「凭证」里有没有收款截图或发货单据。']),
            ('04-stock', '四、库存：核对与成本',
             ['① 库存流水：查某个商品一段时间的进出，用于成本核对。',
              '库存金额不在此页计算，需要时导出库存表在 Excel 里算。']),
        ]),
}


def font(run, name=BODY, size=10.5, bold=False, color=None):
    run.font.name = name
    run.font.size = Pt(size)
    run.bold = bold
    if color is not None:
        run.font.color.rgb = color
    run._element.rPr.rFonts.set(qn('w:eastAsia'), name)


def build(role):
    cfg = ROLES[role]
    man = {m['id']: m for m in json.load(open(os.path.join(HERE, 'shots', role, 'manifest.json'), encoding='utf-8'))}
    doc = Document()
    s = doc.sections[0]
    s.page_width, s.page_height = Cm(21.0), Cm(29.7)
    s.left_margin = s.right_margin = Cm(2.0)
    s.top_margin = s.bottom_margin = Cm(2.0)
    st = doc.styles['Normal']
    st.font.name = BODY
    st.font.size = Pt(10.5)
    st._element.rPr.rFonts.set(qn('w:eastAsia'), BODY)
    st.paragraph_format.line_spacing = 1.4

    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    font(p.add_run('天立独流经销商订货平台'), HEAD, 18, True)
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    font(p.add_run(cfg['title']), HEAD, 16, True)
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    font(p.add_run('北京佳创通程科技有限公司　2026 年 12 月'), BODY, 9.5)
    p = doc.add_paragraph()
    font(p.add_run('网址 https://tianlidl.cn/app/ ，电脑浏览器打开。红框里的数字与下面的步骤一一对应。'), BODY, 10)
    p = doc.add_paragraph()
    font(p.add_run(cfg['who']), BODY, 10)

    for sid, heading, lines in cfg['sections']:
        p = doc.add_paragraph(); p.paragraph_format.space_before = Pt(14)
        p.paragraph_format.keep_with_next = True
        font(p.add_run(heading), HEAD, 13, True)
        item = man.get(sid)
        if item:
            img = item['file'].replace('.png', '-m.png')
            if not os.path.exists(img):
                img = item['file']
            p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.keep_with_next = True
            p.add_run().add_picture(img, width=Cm(16.4))
        for ln in lines:
            p = doc.add_paragraph()
            p.paragraph_format.space_after = Pt(3)
            marks = ln[:2] in ('①', '②', '③', '④') or ln[:1] in ('①', '②', '③', '④')
            font(p.add_run(ln), BODY, 10, False, RED if marks else None)

    out = os.path.join(OUTDIR, cfg['file'] + '.docx')
    doc.save(out)
    print('saved', out)


for r in ROLES:
    build(r)
