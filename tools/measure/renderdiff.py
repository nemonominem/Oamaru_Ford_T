#!/usr/bin/env python3
"""Diff two renders of the same view and fail if anything moved outside the intended region.

The rule (STANDARDS.md §1): a removal or a move changes nothing else. Delete only the part
the reference shows wrong, then prove it: any changed pixel outside the intended region fails.

  renderdiff.py BEFORE AFTER [--region x0,y0,x1,y1] [--max-outside 0.0005] [--threshold 24] [--out diff.png]

BEFORE and AFTER are any images PIL reads (jpg, png, ppm), same size. A pixel counts as changed
when any channel differs by more than --threshold (24 ignores JPEG noise). With --region, changed
pixels outside that box (inclusive, in image pixels) are counted separately; the run fails when
their share of all pixels exceeds --max-outside (default 0.0005, i.e. 0.05%). Without --region
every changed pixel counts as outside. --out writes a picture: changed pixels red, changes outside
the intended region blue. Prints one line ending in PASS or FAIL; exit 0 on PASS, 1 on FAIL,
2 on a usage error (different sizes, unreadable file).
"""
import sys

from PIL import Image, ImageChops


def die(msg):
    print(msg, file=sys.stderr)
    sys.exit(2)


def main(argv):
    args = argv[1:]
    region = None
    max_outside = 0.0005
    threshold = 24
    out = None
    files = []
    i = 0
    while i < len(args):
        a = args[i]
        if a == '--region':
            i += 1
            region = tuple(int(v) for v in args[i].split(','))
            if len(region) != 4:
                die('renderdiff: --region wants x0,y0,x1,y1')
        elif a == '--max-outside':
            i += 1
            max_outside = float(args[i])
        elif a == '--threshold':
            i += 1
            threshold = int(args[i])
        elif a == '--out':
            i += 1
            out = args[i]
        else:
            files.append(a)
        i += 1
    if len(files) != 2:
        die(__doc__)

    before = Image.open(files[0]).convert('RGB')
    after = Image.open(files[1]).convert('RGB')
    if before.size != after.size:
        die('renderdiff: sizes differ: %s vs %s' % (before.size, after.size))
    w, h = before.size

    diff = ImageChops.difference(before, after)
    # A pixel is changed when any channel moves by more than the threshold.
    mask = diff.convert('L').point(lambda v: 255 if v > threshold else 0)
    # convert('L') averages channels; take the max channel instead.
    r, g, b = diff.split()
    mask = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v > threshold else 0)

    total = w * h
    changed = sum(1 for v in mask.tobytes() if v)
    outside = changed
    if region is not None:
        x0, y0, x1, y1 = region
        inside = 0
        px = mask.load()
        for y in range(max(0, y0), min(h, y1 + 1)):
            for x in range(max(0, x0), min(w, x1 + 1)):
                if px[x, y]:
                    inside += 1
        outside = changed - inside

    share = outside / total
    verdict = 'PASS' if share <= max_outside else 'FAIL'
    print('renderdiff: %d px changed of %d (%.4f%%); %d px outside the intended region (%.4f%%, max %.4f%%) -> %s'
          % (changed, total, 100.0 * changed / total, outside, 100.0 * share, 100.0 * max_outside, verdict))

    if out:
        pic = after.copy()
        d = pic.load()
        m = mask.load()
        for y in range(h):
            for x in range(w):
                if m[x, y]:
                    inregion = region is None or (region[0] <= x <= region[2] and region[1] <= y <= region[3])
                    d[x, y] = (255, 0, 0) if inregion else (0, 90, 255)
        pic.save(out)
        print('renderdiff: wrote %s (red = changed inside, blue = changed outside)' % out)

    sys.exit(0 if verdict == 'PASS' else 1)


if __name__ == '__main__':
    main(sys.argv)
