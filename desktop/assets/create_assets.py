from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
p=Path(__file__).parent
logo=Image.open(p/'brand.png').convert('RGB')
logo.save(p/'app.ico', sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
sidebar=Image.new('RGB',(164,314),'#0d1a31'); d=ImageDraw.Draw(sidebar)
d.rectangle((0,0,163,5), fill='#fb943c')
sidebar.paste(logo.resize((116,116),Image.Resampling.LANCZOS),(24,34))
d.text((18,170),'ALGAMMAL',font=ImageFont.truetype(bold,16),fill='#ffffff')
d.text((18,191),'PRINT',font=ImageFont.truetype(bold,16),fill='#7ecfff')
d.line((18,224,146,224), fill='#285274',width=2)
d.text((18,241),'Library  /  Print',font=ImageFont.truetype(font,11),fill='#b5c9dd')
d.rectangle((0,303,163,313),fill='#087dc4')
sidebar.save(p/'installer-sidebar.bmp')
header=Image.new('RGB',(150,57),'white'); header.paste(logo.resize((53,53),Image.Resampling.LANCZOS),(95,2)); header.save(p/'installer-header.bmp')
