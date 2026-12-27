"""Put the new pages into the original manual, keeping its links. usage: merge.py original.pdf partsDir out.pdf"""
import json, os, sys
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject, Fit
from pypdf.annotations import Link
src, parts, out = sys.argv[1:4]
here = os.path.dirname(os.path.abspath(__file__))
data = json.load(open(os.path.join(here, 'pages.json'), encoding='utf8'))
w = PdfWriter(clone_from=src)
part = lambda n: PdfReader(os.path.join(parts, n))
size = float(w.pages[0].mediabox.width)
for new, no in zip(part('replace.pdf').pages, data['replace']):
    assert abs(float(new.mediabox.width) - size) < 1
    tmp = w.add_page(new); old = w.pages[int(no) - 1]
    for k in ('/Contents', '/Resources'): old[NameObject(k)] = tmp.raw_get(k)
    if '/Annots' in old: del old['/Annots']
    w.remove_page(len(w.pages) - 1)
for new, no in zip(part('bars.pdf').pages, json.load(open(os.path.join(here, 'bars.json')))): w.pages[int(no) - 1].merge_page(new)
for new, no in zip(part('marks.pdf').pages, (1, 2)): w.pages[no - 1].merge_page(new)
for new in part('extra.pdf').pages: w.add_page(new)
w.add_annotation(1, Link(rect=(88, 150, 722, 190), target_page_index=96, fit=Fit.fit()))
w.add_metadata({'/Title': 'พระบาท พลัส คู่มือมือถือ ฉบับเมนูใหม่'})
w.write(out)
w = PdfWriter(clone_from=out)  # second pass drops the replaced pages' leftovers
w.write(out)
print(len(w.pages), 'pages')
