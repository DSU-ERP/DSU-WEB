"""Removes the mock-up text baked into the twilight campus photograph
(DSU Campus at Twilight.png) so the landing page can set its own type over it.

Inside fixed boxes around each block of mock-up text (nav, logo, headline,
stats, arrow), pixels much brighter or redder than a heavily blurred copy of
the picture are marked as text, grown a little, and filled by OpenCV's
Telea inpainting. The architecture is outside every box and is not touched.

    python scripts/clean-twilight.py <source.png> <out.png>
"""
import sys
import cv2
import numpy as np

src, out = sys.argv[1], sys.argv[2]
img = cv2.imread(src, cv2.IMREAD_COLOR)
h, w = img.shape[:2]

# (x0, y0, x1, y1) in source pixels (1672 x 941).
BOXES = [
    (55, 30, 360, 115),     # logo and wordmark, slash
    (560, 45, 1610, 95),    # nav links, apply now, red dot
    (95, 170, 520, 440),    # location line and headline (sky)
    (95, 445, 505, 482),    # sentence, first line (sky, above the roof line)
    (95, 482, 380, 512),    # sentence, second line (left of the building)
    (95, 535, 305, 590),    # explore link and underline
    (90, 815, 1115, 895),   # stats and their rules
    (1515, 815, 1600, 900), # round arrow button
]

blur = cv2.GaussianBlur(img, (0, 0), 9).astype(np.int16)
f = img.astype(np.int16)
lum = f.mean(axis=2) - blur.mean(axis=2)
red = (f[:, :, 2] - f[:, :, 1]) - (blur[:, :, 2] - blur[:, :, 1])
mask = np.zeros((h, w), np.uint8)
for x0, y0, x1, y1 in BOXES:
    sub = (lum[y0:y1, x0:x1] > 14) | (red[y0:y1, x0:x1] > 40)
    mask[y0:y1, x0:x1][sub] = 255
# The shield logo is solid (not brighter than its own blur inside): take its box whole.
mask[38:110, 66:126] = 255
mask = cv2.dilate(mask, np.ones((5, 5), np.uint8), iterations=2)

clean = cv2.inpaint(img, mask, 7, cv2.INPAINT_TELEA)
# Soften the filled areas a touch so no smear reads as a shape.
soft = cv2.GaussianBlur(clean, (0, 0), 2.5)
m = cv2.GaussianBlur(mask, (0, 0), 3).astype(np.float32)[..., None] / 255
clean = (soft * m + clean * (1 - m)).astype(np.uint8)
cv2.imwrite(out, clean)
cv2.imwrite(out.replace('.png', '-mask.png'), mask)
print('masked', int((mask > 0).sum()), 'pixels')
