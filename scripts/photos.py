"""Makes the WebP copies of the photos in public/images that the website shows. Run it after adding or changing a JPEG there.

photo.webp is for large places and photo-s.webp for cards. The JPEG stays, for the admin site and for links shared elsewhere.
Needs Pillow: pip install pillow
"""
from pathlib import Path
from PIL import Image

for jpeg in sorted((Path(__file__).parent.parent / 'public/images').rglob('*.jpg')):
    photo = Image.open(jpeg).convert('RGB')
    for ending, width, quality in (('', 1800, 80), ('-s', 800, 76)):
        copy = photo.copy()
        copy.thumbnail((width, width * 2), Image.LANCZOS)
        copy.save(jpeg.with_name(f'{jpeg.stem}{ending}.webp'), quality=quality, method=6)
