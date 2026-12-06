#!/usr/bin/env python3
"""
케어온 시제품 — 직원 전자서명(필기체) 미리 만들기.

Nanum Pen Script(손글씨 펜 폰트)의 글자를 SVG 패스로 떠서,
사람이 사인한 것처럼 살짝 기울이고·글자마다 높이를 흔들고·밑줄 획을 더한
투명 배경 SVG(data URL)를 만든다. 결과는 src/data/signatures.ts 로 저장한다.

  # 폰트(나눔 손글씨 펜, OFL)를 먼저 받는다
  curl -sSL -o tools/nanum-pen.ttf \
    https://raw.githubusercontent.com/google/fonts/main/ofl/nanumpenscript/NanumPenScript-Regular.ttf
  python3 tools/gen-signatures.py tools/nanum-pen.ttf
"""
import json
import math
import re
import sys
import urllib.parse

from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.roundingPen import RoundingPen

FONT_PATH = sys.argv[1] if len(sys.argv) > 1 else 'tools/nanum-pen.ttf'
OUT_TS = 'src/data/signatures.ts'

# 직원 id → 사인에 쓰는 글자(이름/호칭)
SIGNS = {
    '직1': '김병조',
    '직2': '이상훈',
    '직3': '김미숙',
    '직4': '이영자',
    '직5': '박선미',
    '직6': '최은정',
    '직7': '한정희',
}

# 보호자 id → 사인 글자 — 공개 시연용 가상 보호자(어10 김상우의 보호자)
GUARDIAN_SIGNS = {
    '보10': '김상우',
}

# 운영위원 id → (명부에 올린 이름, 사인 글자) — 보호자 대표·외부위원은 직원 전자서명이 없어
# 시연용 기본 서명을 미리 만들어 둔다. 5-6 운영위원 화면에서 실제 서명으로 다시 등록한다.
COMMITTEE_SIGNS = {
    '위3': ('박정숙', '박정숙'),
    '위4': ('최영수', '최영수'),
    '위6': ('한지훈', '한지훈'),
}

font = TTFont(FONT_PATH)
cmap = font.getBestCmap()
glyphset = font.getGlyphSet()
upem = font['head'].unitsPerEm
INK = '#1d2433'


def glyph_path(ch: str) -> tuple[str, float]:
    gname = cmap.get(ord(ch))
    if not gname:
        return '', 0.0
    glyph = glyphset[gname]
    pen = SVGPathPen(glyphset)
    glyph.draw(pen)
    return pen.getCommands(), float(glyph.width)


def signature_svg(text: str, seed: int) -> str:
    size = 46.0          # 글자 크기(px, viewBox 기준)
    scale = size / upem
    tilt = -3.0 + (seed % 5) * 0.9        # 전체 기울기 -3°~+0.6°
    base_y = 52.0
    x = 12.0
    parts: list[str] = []
    for i, ch in enumerate(text):
        d, adv = glyph_path(ch)
        if not d:
            continue
        # 글자마다 높이·기울기를 조금씩 흔든다(손으로 쓴 느낌)
        dy = math.sin((seed + i * 7) * 0.9) * 1.6
        rot = (math.sin((seed + i * 5) * 1.3)) * 2.4
        # 자간을 좁혀 글자가 살짝 이어지게
        step = adv * scale * (0.94 if i else 1)
        r = math.radians(rot)
        cx, cy = x + adv * scale / 2, base_y + dy - size * 0.32
        # 회전 → 이동 → 폰트 좌표(y 위) 뒤집기
        a, b = math.cos(r), math.sin(r)
        matrix = (a, b, -b, a, cx - a * cx + b * cy, cy - b * cx - a * cy)
        spen = SVGPathPen(glyphset)
        pen = RoundingPen(spen, lambda v: float(f'{v:.1f}'))
        # TransformPen은 '바깥에 감쌀수록 먼저' 적용된다 — 뒤집기 → 확대 → 회전 → 이동 순서
        tpen = TransformPen(pen, (1, 0, 0, 1, x, base_y + dy))
        tpen = TransformPen(tpen, matrix)
        tpen = TransformPen(tpen, (scale, 0, 0, scale, 0, 0))
        tpen = TransformPen(tpen, (1, 0, 0, -1, 0, 0))
        glyphset[cmap[ord(ch)]].draw(tpen)
        d2 = re.sub(r'-?\d+\.\d+', lambda m: f'{float(m.group()):.1f}'.rstrip('0').rstrip('.'), spen.getCommands())
        parts.append(f'<path d="{d2}" fill="{INK}"/>')
        x += step

    width = max(150.0, x + 14)
    # 밑줄 획 — 끝으로 갈수록 살짝 들리고, 가운데가 조금 처진다
    uy = base_y + 9
    ux0, ux1 = 10.0, width - 10.0
    underline = (
        f'M{ux0:.0f} {uy + 1:.0f} '
        f'C {ux0 + (ux1 - ux0) * 0.28:.0f} {uy + 3 + (seed % 3):.0f}, '
        f'{ux0 + (ux1 - ux0) * 0.62:.0f} {uy - 2:.0f}, '
        f'{ux1:.0f} {uy - 1 - (seed % 4):.0f}'
    )
    # 끝에 짧은 삐침(사인의 마무리 획)
    flick = (
        f'M{ux1 - 18:.0f} {uy - 1:.0f} '
        f'C {ux1 - 8:.0f} {uy - 12:.0f}, {ux1 - 2:.0f} {uy - 20:.0f}, {ux1 + 2:.0f} {uy - 26:.0f}'
    )
    h = 76
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width:.0f}" height="{h}" '
        f'viewBox="0 0 {width:.0f} {h}" role="img">'
        f'<g transform="rotate({tilt:.2f} {width / 2:.0f} {base_y:.0f})">'
        + ''.join(parts)
        + f'<path d="{underline}" stroke="{INK}" stroke-width="2.3" fill="none" stroke-linecap="round"/>'
        + f'<path d="{flick}" stroke="{INK}" stroke-width="2.0" fill="none" stroke-linecap="round"/>'
        + '</g></svg>'
    )


def data_url(svg: str) -> str:
    return 'data:image/svg+xml;charset=utf-8,' + urllib.parse.quote(svg, safe='()*!')


lines = [
    '/* ────────────────────────────────────────────────────────────',
    ' * 직원 기본 전자서명(시제품) — 손글씨 펜 폰트의 글자를 SVG 패스로 떠서',
    ' * 살짝 기울이고 밑줄 획을 더한 사인. tools/gen-signatures.py가 만든다.',
    ' *  · 5-1에서 직원이 직접 그린 서명이 있으면 그것이 우선이며, 이 값은',
    ' *    비어 있는 직원 칸을 채우는 기본값으로만 쓴다(store.tsx ensureStaffSignatures).',
    ' * ──────────────────────────────────────────────────────────── */',
    '',
    '/** 직원 id → 사인에 쓰는 글자 — 공개 시연용 가상 이름 */',
    'export const DEMO_SIGN_TEXT: Record<string, string> = {',
]
for sid, text in SIGNS.items():
    lines.append(f"  {sid!r}: {text!r},")
lines += ['}', '', '/** 직원 id → data:image/svg+xml 사인 */', 'export const DEMO_SIGNATURES: Record<string, string> = {']
for i, (sid, text) in enumerate(SIGNS.items()):
    lines.append(f'  {sid}:')
    lines.append(f'    {json.dumps(data_url(signature_svg(text, i * 3 + 1)), ensure_ascii=False)},')
lines += ['}', '', '/** 보호자 id → data:image/svg+xml 사인 — 1-1 편철의 보호자 서명란에 들어간다 */', 'export const DEMO_GUARDIAN_SIGNATURES: Record<string, string> = {']
for i, (gid, text) in enumerate(GUARDIAN_SIGNS.items()):
    lines.append(f'  {gid}:')
    lines.append(f'    {json.dumps(data_url(signature_svg(text, 40 + i * 3)), ensure_ascii=False)},')
lines += [
    '}',
    '',
    '/** 운영위원(보호자 대표·외부위원) 시연 기본 서명 — id → { 명부 이름, 서명 }',
    ' *  · 명부의 이름이 이 값과 같을 때만 채운다(다른 사람으로 바뀐 칸은 건드리지 않는다).',
    ' */',
    'export const DEMO_COMMITTEE_SIGNATURES: Record<string, { name: string; dataUrl: string }> = {',
]
for i, (cid, (cname, text)) in enumerate(COMMITTEE_SIGNS.items()):
    lines.append(f'  {cid}: {{')
    lines.append(f"    name: {json.dumps(cname, ensure_ascii=False)},")
    lines.append(f'    dataUrl:')
    lines.append(f'      {json.dumps(data_url(signature_svg(text, 60 + i * 4)), ensure_ascii=False)},')
    lines.append('  },')
lines += ['}', '']

with open(OUT_TS, 'w', encoding='utf-8') as f:
    f.write('\n'.join(lines))
print(
    f'wrote {OUT_TS}: {len(SIGNS)} staff, {len(GUARDIAN_SIGNS)} guardian, '
    f'{len(COMMITTEE_SIGNS)} committee signatures'
)
