#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""areumdaun-care 직책별 권한 분리 기준표 HTML 생성 (A4 인쇄용)."""
import json, re, html

BASE = '/workspace/work/areumdaun-care'
data = json.load(open(f'{BASE}/tmp/matrix.json'))
matrix = data['matrix']
staff = data['staff']

src = open(f'{BASE}/src/lib/permissions.ts', encoding='utf-8').read()
docs = re.findall(r"\{ key: '([^']+)', no: '([^']+)', label: '([^']+)', group: '([^']+)' \}", src)
ROLES = ['대표', '시설장', '사회복지사', '간호조무사', '물리치료사', '요양보호사', '조리원', '운전원']
ROLE_KO = {'대표': '대표(원장)', '시설장': '시설장', '사회복지사': '사회복지사', '간호조무사': '간호조무사',
           '물리치료사': '물리치료사', '요양보호사': '요양보호사', '조리원': '조리원', '운전원': '운전원'}
GROUPS = []
for k, no, label, g in docs:
    if g not in GROUPS:
        GROUPS.append(g)


def chips(p):
    out = []
    if p.get('view'):
        out.append('열')
    if p.get('write'):
        out.append('작')
    if p.get('editAny'):
        out.append('수*')
    elif p.get('editOwn'):
        out.append('수')
    if p.get('del'):
        out.append('삭')
    if p.get('sign'):
        out.append('서')
    return out or ['—']


def counts(role):
    c = {'view': 0, 'write': 0, 'edit': 0, 'del': 0, 'sign': 0}
    for k, _, _, _ in docs:
        p = matrix[k][role]
        if p.get('view'):
            c['view'] += 1
        if p.get('write'):
            c['write'] += 1
        if p.get('editOwn') or p.get('editAny'):
            c['edit'] += 1
        if p.get('del'):
            c['del'] += 1
        if p.get('sign'):
            c['sign'] += 1
    return c


def matrix_table(roles):
    head = ''.join(f'<th class="role">{ROLE_KO[r]}</th>' for r in roles)
    rows = ''
    for g in GROUPS:
        rows += f'<tr class="grp"><td colspan="{1 + len(roles) + 1}">{g}</td></tr>'
        for k, no, label, gg in docs:
            if gg != g:
                continue
            cells = ''
            for r in roles:
                cs = chips(matrix[k][r])
                cls = 'none' if cs == ['—'] else ('full' if '수*' in cs else '')
                cells += '<td class="cell %s">%s</td>' % (cls, ' '.join(f'<i>{html.escape(c)}</i>' for c in cs))
            rows += f'<tr><td class="no">{no}</td><td class="doc">{html.escape(label)}</td>{cells}</tr>'
    return f'''<table class="mx"><thead><tr><th class="no">번호</th><th class="doc">문서(메뉴)</th>{head}</tr></thead><tbody>{rows}</tbody></table>'''


SHORT = {
    '대표': '전체 권한·최고 관리자(권한 설정 포함)',
    '시설장': '전 문서 수정, 권한 설정 가능(대표 칸 제외)',
    '사회복지사': '수급자·상담·계획·프로그램 담당',
    '간호조무사': '간호·투약·욕창 담당(3. 간호관리)',
    '물리치료사': '물리(작업)치료 담당(4. 치료)',
    '요양보호사': '요양급여 기록 담당(2. 요양급여)',
    '조리원': '식단표·감염병 관리 담당',
    '운전원': '외출·외박 관리 담당',
}
staff_rows = ''.join(
    "<tr><td class='c'>" + html.escape(s['id']) + "</td><td>" + html.escape(s['name']) + "</td><td class='c'>"
    + html.escape(ROLE_KO.get(s['role'], s['role'])) + "</td><td class='c num'>" + html.escape(s['phone'])
    + "</td><td class='small'>" + SHORT.get(s['role'], '') + "</td></tr>"
    for s in staff
)

NOTE = {
    '대표': '전 문서 작성·수정·삭제·서명 + 권한 설정(최고 관리자)',
    '시설장': '전 문서 수정까지 통과. 삭제는 대표가 부여, 권한 설정 가능',
    '사회복지사': '1. 수급자관리·1-3 계획/결과·상담·프로그램·회의록 작성',
    '간호조무사': '3. 간호관리(3-1·3-2·3-3·3-9) 작성, 2-1은 조회만',
    '물리치료사': '4. 물리(작업)치료 평가·제공기록 작성',
    '요양보호사': '2. 요양급여(2-1·2-2·2-3) 작성, 간호기록은 조회만',
    '조리원': '6-1 식단표·6-3-1 감염병 관리 작성',
    '운전원': '1-5 외출·외박 관리 작성, 나머지 조회',
}
sum_rows = ''
for r in ROLES:
    c = counts(r)
    sum_rows += (
        "<tr><td class='role'>" + ROLE_KO[r] + "</td>"
        + "<td class='c num'>" + str(c['view']) + "/" + str(len(docs)) + "</td>"
        + "<td class='c num'>" + str(c['write']) + "</td>"
        + "<td class='c num'>" + str(c['edit']) + "</td>"
        + "<td class='c num'>" + str(c['del']) + "</td>"
        + "<td class='c num'>" + str(c['sign']) + "</td>"
        + "<td class='note'>" + NOTE[r] + "</td></tr>"
    )

auto_rows = [
    ('3-1 간호기록지(주간)', '혈압·맥박·체온·호흡·체중·당뇨, 욕창·체위변경·도뇨관·흡인, 주간 특이사항',
     '2-1 [혈압/체온] 칸, [건강 및 간호관리 특이사항]', "‘3-1 자동’ 배지 · [간호기록 불러오기]"),
    ('3-4 활력징후(일일)', '시각별 혈압·체온·맥박·호흡·체중·혈당',
     '2-1 혈압/체온(3-1 값이 비었을 때), 연계 카드 ‘3-4 측정’', "‘3-4 자동’ 배지"),
    ('3-9 투약관리', '처방약·1회 투약량·투약 시각·체크 수',
     '2-1 건강·간호 특이사항에 ‘투약: …’', "‘3-9 자동’ 배지"),
    ('8-2 근무일정표', '날짜별 주·야·전·반 근무자', '2-1 머리글 근무자·영역 작성자(당일 근무자 자동 매칭)', '기존 연동 유지'),
    ('1-3 기초평가·욕구사정', '욕구사정 11영역·급여제공계획', '1-2 전체 현황·10-11 평가준비가 같은 저장본을 읽음', '기존 연동 유지'),
    ('1-1·1-3 계약서·계획', '보호자 서명 요청·회수', '원본 서식 서명란 자동 기입 + 발송/완료 이력', '10-12 보호자 서명'),
]
auto_html = ''.join(
    f'<tr><td class="src">{html.escape(a)}</td><td>{html.escape(b)}</td><td>{html.escape(c)}</td><td class="c small">{html.escape(d)}</td></tr>'
    for a, b, c, d in auto_rows
)

CSS = '''
@page { size: A4; margin: 14mm 12mm 14mm 12mm; }
* { box-sizing: border-box; }
body { font-family: "Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif; color:#191f28; font-size:10px; line-height:1.5; margin:0; }
h1,h2,h3 { margin:0; }
.page { page-break-after: always; }
.page:last-child { page-break-after: auto; }
.brand { display:flex; align-items:center; gap:8px; margin-bottom:14px; }
.logo { width:30px; height:30px; border-radius:9px; background:linear-gradient(135deg,#03c75a,#009a44); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:900; font-size:15px; }
.brand b { font-size:14px; }
.brand span { font-size:9px; color:#8b95a1; }
h1 { font-size:23px; letter-spacing:-0.6px; margin:6px 0 4px; }
.sub { color:#4e5968; font-size:11px; margin-bottom:16px; }
.meta { display:flex; gap:18px; color:#8b95a1; font-size:9px; border-top:1px solid #e5e8eb; padding-top:8px; margin-top:10px; }
h2 { font-size:13px; margin:16px 0 7px; color:#0b7a45; letter-spacing:-0.2px; }
h2 .n { display:inline-block; background:#03c75a; color:#fff; border-radius:4px; font-size:9px; padding:1px 5px; margin-right:5px; vertical-align:2px; }
p, li { font-size:10px; color:#333d4b; }
ul { margin:4px 0 0 14px; padding:0; }
li { margin:2px 0; }
table { width:100%; border-collapse:collapse; }
th, td { border:1px solid #e5e8eb; padding:3px 4px; vertical-align:middle; }
th { background:#f2f4f6; font-size:9px; color:#4e5968; font-weight:700; }
td { font-size:9px; }
.c { text-align:center; } .num { font-variant-numeric: tabular-nums; }
.cards { display:grid; grid-template-columns: repeat(3,1fr); gap:7px; margin:8px 0 4px; }
.card { border:1px solid #e5e8eb; border-radius:8px; padding:8px 9px; background:#fff; }
.card b { display:block; font-size:10.5px; margin-bottom:3px; color:#191f28; }
.card p { margin:0; font-size:9px; color:#4e5968; }
.flow { display:flex; align-items:stretch; gap:5px; margin:8px 0; }
.step { flex:1; border:1px solid #d6f0e2; background:#f4fdf8; border-radius:8px; padding:7px 8px; }
.step i { display:inline-block; background:#03c75a; color:#fff; font-style:normal; font-weight:800; font-size:8.5px; border-radius:4px; padding:1px 5px; margin-bottom:3px; }
.step b { display:block; font-size:9.5px; margin-bottom:2px; }
.step p { margin:0; font-size:8.5px; color:#4e5968; line-height:1.45; }
.arrow { align-self:center; color:#03c75a; font-weight:900; }
.mx th, .mx td { padding:1.2px 3px; }
.mx td, .mx th { font-size:8px; line-height:1.25; }
.mx th.role { width:74px; font-size:8px; }
.mx td.no { width:44px; text-align:center; color:#6b7684; font-weight:700; }
.mx td.doc { width:150px; font-weight:600; }
.mx tr.grp td { background:#eef7f2; color:#0b7a45; font-size:8px; font-weight:800; padding:1px 5px; }
.mx td.cell { text-align:center; white-space:nowrap; }
.mx td.cell.none { color:#c9cdd2; }
.mx td.cell i { font-style:normal; display:inline-block; font-size:7.5px; font-weight:700; border-radius:3px; padding:0 2.5px; margin:0 1px; background:#e8f8ee; color:#0b7a45; }
.mx td.cell i:nth-child(3) { background:#eef3ff; color:#2f5bd3; }
.mx td.cell i:nth-child(4) { background:#ffeef0; color:#c4314b; }
.legend { display:flex; gap:12px; margin:6px 0 8px; font-size:8.5px; color:#4e5968; flex-wrap:wrap; }
.legend b { color:#0b7a45; }
.twocol { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
.box { border:1px solid #e5e8eb; border-radius:8px; padding:9px 10px; }
.box h3 { font-size:10.5px; margin-bottom:4px; }
.callout { border-left:3px solid #03c75a; background:#f7fbf9; padding:7px 10px; font-size:9.5px; color:#333d4b; margin:8px 0; }
.warn { border-left:3px solid #f5a623; background:#fff9ee; padding:7px 10px; font-size:9px; color:#5b4100; margin:8px 0; }
.small { font-size:8.5px; color:#6b7684; }
.foot { position:absolute; bottom:0; }
'''

HTML_DOC = f'''<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>areumdaun-care 직책별 권한 분리 기준표</title><style>{CSS}</style></head>
<body>

<section class="page">
  <div class="brand"><div class="logo">♥</div><div><b>아름다운요양원 CARE</b><br><span>기록·평가 ERP (areumdaun-care) · https://mensa1905.github.io/areumdaun-care/</span></div></div>
  <h1>직책별 권한 분리 기준표</h1>
  <div class="sub">휴대폰 로그인 · 작성/수정 분리 · 기관별 맞춤 권한 · 간호→요양 자동 연계 · 서류 전자서명</div>
  <div class="meta"><span>작성 2026-12-01</span><span>대상 아름다운요양원</span><span>근거 노인장기요양보험법 시행규칙 [별지 제16호서식]·노인복지법 시행규칙</span><span>개정 이력 v1.0</span></div>

  <h2><span class="n">1</span>이 기준표를 쓰는 이유</h2>
  <p>요양원마다 문서를 작성하는 사람이 조금씩 다릅니다. 그래서 프로그램은 <b>최소 권한</b>으로 시작하되, 대표(원장)와 권한을 받은 시설장이 문서·직책별로 권한을 직접 주고 뺄 수 있게 만들었습니다. 권한은 다섯 가지 동작으로 나눕니다 — <b>열람 · 작성 · 수정 · 삭제 · 서명</b>.</p>
  <div class="cards">
    <div class="card"><b>열람</b><p>메뉴를 열어 내용을 봅니다. 열람이 없으면 메뉴 자체가 보이지 않습니다.</p></div>
    <div class="card"><b>작성 (신규)</b><p>새 문서를 처음 만듭니다. <b>[작성하기]</b> 버튼에 해당합니다.</p></div>
    <div class="card"><b>수정 (기존)</b><p>이미 저장된 기록을 고칩니다. <b>[수정]</b> 버튼에 해당하며 본인 것/타인 것으로 나뉩니다.</p></div>
    <div class="card"><b>삭제</b><p>저장된 기록을 지웁니다. 기본은 대표만 가지며 필요 시 부여합니다.</p></div>
    <div class="card"><b>서명</b><p>서류 하단 <b>[서명하기]</b>로 8-1 등록 서명을 넣습니다.</p></div>
    <div class="card"><b>작성만·수정잠금</b><p>작성은 되지만 저장한 뒤에는 고칠 수 없습니다. 수정은 시설장·대표가 합니다.</p></div>
  </div>
  <div class="callout"><b>핵심 원칙</b> — ① 작성과 수정은 별개입니다. 어떤 직책에는 <b>작성만</b> 주고 수정은 잠글 수 있습니다. ② 수정 권한은 시설장과 대표(원장)가 전 문서에 대해 가집니다(대표는 시설장 권한까지 주거나 뺄 수 있음). ③ 권한을 바꾸면 <b>즉시</b> 메뉴와 [작성하기]·[수정]·[서명하기] 버튼에 반영됩니다.</div>

  <h2><span class="n">2</span>계정과 휴대폰 로그인</h2>
  <div class="flow">
    <div class="step"><i>1</i><b>8-1 직원 등록</b><p>성명·직책(자격)·휴대폰 번호·서명(직접 그리기)을 등록합니다.</p></div>
    <div class="arrow">→</div>
    <div class="step"><i>2</i><b>휴대폰 번호 로그인</b><p>로그인 화면에서 등록된 번호를 입력합니다.</p></div>
    <div class="arrow">→</div>
    <div class="step"><i>3</i><b>직책 자동 판별</b><p>이름·직책을 확인해 그 직책의 권한을 즉시 적용합니다.</p></div>
    <div class="arrow">→</div>
    <div class="step"><i>4</i><b>문서 작성·서명</b><p>권한이 있는 문서만 열리고 [작성하기]/[수정]/[서명하기]가 동작합니다.</p></div>
  </div>
  <table style="margin-top:6px"><thead><tr><th style="width:52px">직원ID</th><th style="width:90px">성명</th><th style="width:110px">직책(자격)</th><th style="width:120px">로그인 번호</th><th>비고</th></tr></thead><tbody>{staff_rows}</tbody></table>
  <div class="warn">시제품 화면은 공개 저장소이므로 실제 개인정보를 넣지 않습니다. 위 번호는 <b>비식별 샘플(010-0000-0001~0009)</b>이며, 수급자도 어1~어9 가상 인물입니다. 실제 운영 시 8-1에서 각 직원의 실제 번호로 바꾸면 그 번호가 로그인 번호가 됩니다.</div>
  <p class="small">로그아웃하거나 다른 직원으로 전환하면 다시 휴대폰 번호 로그인을 거칩니다. 로그인 기록(직원·시각)은 그 브라우저에 남아 서명·권한 판정에 함께 쓰입니다.</p>
</section>

<section class="page">
  <h2><span class="n">3</span>직책별 1차 기본 권한 (최소 권한 출발점)</h2>
  <table><thead><tr><th style="width:96px">직책</th><th style="width:58px">열람</th><th style="width:52px">작성</th><th style="width:52px">수정</th><th style="width:46px">삭제</th><th style="width:46px">서명</th><th>주 담당 문서</th></tr></thead><tbody>{sum_rows}</tbody></table>
  <p class="small" style="margin-top:4px">열람·작성·수정·서명은 ‘문서 수’ 기준입니다(전체 {len(docs)}개 문서). 수정은 본인수정과 타인수정을 합쳐 셉니다.</p>

  <h2><span class="n">4</span>기관별 맞춤 설정 — 8-11 직책별 권한 설정</h2>
  <ul>
    <li><b>들어가는 곳</b> — 좌측 메뉴 [8. 직원관리 → 8-11 직책별 권한 설정]. 대표(원장)와 권한을 받은 시설장이 사용합니다.</li>
    <li><b>방법</b> — 직책 탭을 고르고 문서 줄에서 <b>열람 / 작성 / 본인수정 / 타인수정 / 삭제 / 서명</b> 체크를 누르면 즉시 저장됩니다. 표 위 [작성만·수정잠금]을 누르면 그 직책이 작성하는 모든 문서가 ‘작성만’으로 바뀝니다.</li>
    <li><b>규칙</b> — 열람을 끄면 작성·수정·삭제·서명이 함께 꺼집니다. 타인수정을 켜면 본인수정도 함께 켜집니다. <b>대표(원장) 칸은 대표만</b> 바꿀 수 있어 시설장이 대표 권한을 빼앗을 수 없습니다.</li>
    <li><b>반영</b> — 저장을 기다리지 않고 바로 적용됩니다. 권한이 없는 메뉴는 좌측 메뉴에서 숨겨지고, 문서의 [작성하기]/[수정]/[서명하기] 버튼이 잠기며 사유가 표시됩니다.</li>
    <li><b>되돌리기</b> — [직책 기본값]을 누르면 그 직책이 최소 권한 기본값으로 돌아갑니다.</li>
  </ul>
  <div class="twocol" style="margin-top:8px">
    <div class="box"><h3>예시 A — 요양보호사는 2-1 작성만</h3><p class="small">8-11 → 요양보호사 → [작성만·수정잠금]. 요양보호사는 2-1을 새로 쓰고 저장할 수 있지만, 저장한 기록의 [수정]은 잠깁니다. 잘못 적은 기록은 시설장·대표가 고칩니다.</p></div>
    <div class="box"><h3>예시 B — 간호조무사에게 3-9까지</h3><p class="small">8-11 → 간호조무사 → 3-9 투약관리 [작성]·[본인수정]·[서명]을 켭니다. 간호기록과 투약이 같은 사람 손에서 이뤄지고, 2-1에는 자동으로 값이 내려갑니다.</p></div>
  </div>
  <div class="box" style="margin-top:8px"><h3>권한이 잠겼을 때 화면에 뜨는 문구</h3>
    <ul class="small" style="margin-left:12px">
      <li>작성만 허용: “{ROLE_KO['요양보호사']}은(는) 이 문서를 새로 작성할 수 있지만, 저장한 기록의 수정은 허용되지 않습니다. 수정은 시설장·대표가 합니다.”</li>
      <li>조회만 허용: “이 문서를 수정할 권한이 없습니다. 8-11 권한 설정에서 대표가 조정합니다.”</li>
      <li>열람 불가: “접근 권한이 없습니다 — 현재 직책 ○○에는 [2-1 요양급여제공 기록] 조회 권한이 없습니다.”</li>
    </ul>
  </div>
</section>

<section class="page">
  <h2><span class="n">5</span>문서 × 직책 권한 매트릭스 (1/2)</h2>
  <div class="legend"><span><b>열</b> 열람</span><span><b>작</b> 작성(신규)</span><span><b>수</b> 본인수정</span><span><b>수*</b> 타인수정</span><span><b>삭</b> 삭제</span><span><b>서</b> 서명</span><span>— 권한 없음</span></div>
  {matrix_table(['대표', '시설장', '사회복지사', '간호조무사'])}
</section>

<section class="page">
  <h2><span class="n">5</span>문서 × 직책 권한 매트릭스 (2/2)</h2>
  <div class="legend"><span><b>열</b> 열람</span><span><b>작</b> 작성(신규)</span><span><b>수</b> 본인수정</span><span><b>수*</b> 타인수정</span><span><b>삭</b> 삭제</span><span><b>서</b> 서명</span><span>— 권한 없음</span></div>
  {matrix_table(['물리치료사', '요양보호사', '조리원', '운전원'])}
</section>

<section class="page">
  <h2><span class="n">6</span>자동 연계 항목표</h2>
  <p>간호조무사가 3. 간호관리에 기록하면 요양보호사 일지(2-1)에 같은 날짜·어르신 기준으로 값이 내려갑니다. 손으로 두 번 적지 않습니다.</p>
  <table><thead><tr><th style="width:104px">연계 원천</th><th style="width:190px">기록 항목</th><th>2-1에 반영되는 곳</th><th style="width:108px">표시·동작</th></tr></thead><tbody>{auto_html}</tbody></table>
  <div class="callout"><b>쓰는 순서</b> — ① 간호조무사가 3-1·3-4·3-9에 기록·저장 → ② 요양보호사가 2-1을 열면 주간 카드에 날짜별 ‘3-1 / 3-4 / 3-9 자동’ 배지와 값이 보임 → ③ [간호기록 불러오기]를 누르면 혈압/체온·건강 및 간호관리 특이사항에 채워짐(이미 손으로 적은 칸은 그대로 둠) → ④ [저장] 후 주간·월간 기록지 출력에도 반영.</div>

  <h2><span class="n">7</span>서류 서명 흐름 — 8-1 등록 서명 자동 불러오기</h2>
  <div class="flow">
    <div class="step"><i>1</i><b>8-1 서명 등록</b><p>직원 정보에서 손가락·마우스로 서명(도장)을 한 번 등록합니다.</p></div>
    <div class="arrow">→</div>
    <div class="step"><i>2</i><b>휴대폰 로그인</b><p>등록된 번호로 접속하면 서명자·직책이 정해집니다.</p></div>
    <div class="arrow">→</div>
    <div class="step"><i>3</i><b>[서명하기]</b><p>2-1·3-1·1-3·6-4 하단 서명란에서 누르면 등록 서명이 그대로 기입됩니다.</p></div>
    <div class="arrow">→</div>
    <div class="step"><i>4</i><b>백데이터 저장</b><p>서명 일시·서명자·직책·번호·기기·문서 요약을 남기고 10-12 ‘서류 서명’ 탭에서 조회합니다.</p></div>
  </div>
  <p class="small">등록된 서명이 없을 때만 “등록된 서명이 없습니다 → 8-1 직원 정보에서 서명 등록” 안내가 뜹니다. 서명 권한이 없는 직책은 [서명하기]가 잠기고 ‘서명 권한 없음’으로 표시됩니다.</p>

  <h2><span class="n">8</span>남은 한계와 운영 주의</h2>
  <ul>
    <li>지금은 <b>GitHub Pages 정적 시제품</b>이라 입력값이 각자 브라우저(localStorage)에 저장됩니다. 여러 사람이 같은 기록을 함께 보려면 서버·DB가 필요합니다.</li>
    <li>휴대폰 로그인은 <b>번호 일치 확인</b>까지만 합니다. 실제 운영에서는 본인 인증(문자 인증번호)을 붙여야 합니다.</li>
    <li>권한은 이 브라우저의 설정값을 따릅니다. 실제 운영에서는 기관 서버에 저장해 모든 기기가 같은 기준을 쓰도록 해야 합니다.</li>
    <li>공개 저장소이므로 실제 직원·수급자 정보는 넣지 않습니다(비식별 샘플만). MYBOX의 실제 자료는 프로그램에 넣지 않습니다.</li>
  </ul>
  <div class="meta" style="margin-top:14px"><span>아름다운요양원 · areumdaun-care</span><span>직책별 권한 분리 기준표 v1.0</span><span>2026-12-01</span><span>문의 김병조 대표(원장)</span></div>
</section>
</body></html>'''

open(f'{BASE}/tmp/권한분리_기준표.html', 'w', encoding='utf-8').write(HTML_DOC)
print('html written', len(HTML_DOC))
