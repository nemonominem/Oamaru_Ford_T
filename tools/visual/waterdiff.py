#!/usr/bin/env python3
"""Prove a watershots.mjs A/B changes visible water pixels only, and measure their light.

Run with .vibe/env python3 (PIL and numpy). The four inputs are lossless PNGs rendered
synchronously from one unstepped scene: old uniforms, new uniforms, independent flat
magenta water, and the same full scene with water hidden. Coverage is mask != no-water,
so occluders and antialiased edges are included without inferring anything from old/new.

Coverage above 50% of the frame, a magenta key in no-water, or key pixels outside coverage
is rejected as a degenerate or mixed run. --self-test proves the checker detects a synthetic
change outside the independent mask (where the old/new union would hide it) and rejects both
degenerate cases.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont


def rgb(path):
    return np.asarray(Image.open(path).convert('RGB'), dtype=np.float64)


def luma(a):
    return (a * [0.2126, 0.7152, 0.0722]).sum(2)


MAX_COVERAGE_SHARE = 0.5


def magenta_key(a):
    return (a[:, :, 0] > 250) & (a[:, :, 1] < 5) & (a[:, :, 2] > 250)


def measure(old, new, mask, hidden):
    if old.shape != new.shape or old.shape != mask.shape or old.shape != hidden.shape:
        raise ValueError(f'shape mismatch: {old.shape} {new.shape} {mask.shape} {hidden.shape}')
    key = magenta_key(mask)
    hidden_key = magenta_key(hidden)
    if not key.any():
        raise ValueError('magenta key is absent; the independent water mask shader did not run')
    if hidden_key.any():
        raise ValueError('magenta key is present in the no-water frame; the target was not hidden or the files are mixed')
    coverage = np.abs(mask - hidden).max(2) > 0
    if not coverage.any():
        raise ValueError('water coverage is empty; the independent mask/no-water pair does not prove anything')
    coverage_share = float(coverage.mean())
    if coverage_share > MAX_COVERAGE_SHARE:
        raise ValueError(f'water coverage share {coverage_share:.6f} exceeds {MAX_COVERAGE_SHARE:.6f}; degenerate mask rejected')
    if (key & ~coverage).any():
        raise ValueError('magenta key pixels lie outside coverage; the mask/no-water files are not one run')
    ab = np.abs(old - new).max(2) > 0
    outside = ab & ~coverage
    old_luma = float(luma(old)[coverage].mean())
    new_luma = float(luma(new)[coverage].mean())
    result = {
        'changedPixels': int(ab.sum()),
        'waterCoveragePixels': int(coverage.sum()),
        'waterCoverageShare': round(coverage_share, 6),
        'changedOutsideWaterCoverage': int(outside.sum()),
        'magentaKeyPixels': int(key.sum()),
        'magentaKeyPixelsInNoWater': int(hidden_key.sum()),
        'oldMeanRgb': old[coverage].mean(0).round(3).tolist(),
        'newMeanRgb': new[coverage].mean(0).round(3).tolist(),
        'oldLumaMean': round(old_luma, 3),
        'newLumaMean': round(new_luma, 3),
        'lumaReductionPercent': round((1 - new_luma / old_luma) * 100, 3),
        'coverageSource': 'independent magenta-water versus no-water renders',
    }
    return result, ab, coverage, outside


def self_test():
    old = np.full((2, 2, 3), 10.0)
    new = np.full((2, 2, 3), 20.0)
    hidden = np.zeros((2, 2, 3))
    mask = np.zeros((2, 2, 3))
    mask[0, 0] = [255.0, 0.0, 255.0]
    result, ab, _, _ = measure(old, new, mask, hidden)
    assert result['changedPixels'] == 4
    assert result['waterCoveragePixels'] == 1
    assert result['changedOutsideWaterCoverage'] == 3, result
    old_coverage = np.abs(old - hidden).max(2) > 0
    new_coverage = np.abs(new - hidden).max(2) > 0
    tautological_outside = ab & ~(old_coverage | new_coverage)
    assert int(tautological_outside.sum()) == 0, 'self-test must distinguish the independent mask from the old union'
    mask[:] = [255.0, 0.0, 255.0]
    try:
        measure(old, new, mask, hidden)
    except ValueError as error:
        assert 'degenerate mask rejected' in str(error), error
    else:
        raise AssertionError('full-frame coverage must be rejected')
    mask[:] = 0.0
    mask[0, 0] = [255.0, 0.0, 255.0]
    hidden[0, 0] = [255.0, 0.0, 255.0]
    try:
        measure(old, new, mask, hidden)
    except ValueError as error:
        assert 'no-water frame' in str(error), error
    else:
        raise AssertionError('a magenta key in the no-water frame must be rejected')
    print('WATER-DIFF SELF-TEST PASS: synthetic outside change detected: 3 (old/new union would say 0); full coverage and no-water key rejected')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('old', type=Path, nargs='?')
    parser.add_argument('new', type=Path, nargs='?')
    parser.add_argument('mask', type=Path, nargs='?')
    parser.add_argument('no_water', type=Path, nargs='?')
    parser.add_argument('--sheet', type=Path)
    parser.add_argument('--json', type=Path)
    parser.add_argument('--self-test', action='store_true')
    args = parser.parse_args()
    if args.self_test:
        if args.old or args.new or args.mask or args.no_water:
            parser.error('--self-test takes no image paths')
        self_test()
        return
    if not args.old or not args.new or not args.mask or not args.no_water:
        parser.error('old, new, mask and no_water are required unless --self-test is used')
    old, new, mask, hidden = rgb(args.old), rgb(args.new), rgb(args.mask), rgb(args.no_water)
    try:
        result, ab, coverage, outside = measure(old, new, mask, hidden)
    except ValueError as error:
        raise SystemExit(str(error)) from error
    changed = result['changedPixels']
    covered = result['waterCoveragePixels']
    outside_count = result['changedOutsideWaterCoverage']
    print(f"A/B changed pixels: {changed}")
    print(f"magenta key pixels: {result['magentaKeyPixels']}")
    print(f'water coverage pixels (independent mask/no-water pair): {covered}')
    print(f"water coverage share: {result['waterCoverageShare']:.6f} (degenerate above {MAX_COVERAGE_SHARE:.6f})")
    print(f'A/B changed outside water coverage: {outside_count}')
    print(f"old coverage mean RGB: {result['oldMeanRgb']}; luma mean {result['oldLumaMean']:.3f}")
    print(f"new coverage mean RGB: {result['newMeanRgb']}; luma mean {result['newLumaMean']:.3f}")
    print(f"luma reduction: {result['lumaReductionPercent']}%")
    if args.json:
        args.json.parent.mkdir(parents=True, exist_ok=True)
        args.json.write_text(json.dumps(result, indent=2) + '\n')
    if args.sheet:
        height, width = ab.shape
        canvas = Image.new('RGB', (width * 2, height * 2 + 60), (20, 20, 20))
        draw = ImageDraw.Draw(canvas)
        font = ImageFont.load_default()
        for i, (label, a) in enumerate((('OLD uniforms', old), ('NEW uniforms', new))):
            draw.text((i * width + 10, 5), label, fill='white', font=font)
            canvas.paste(Image.fromarray(a.astype('uint8')), (i * width, 30))
        difference = np.clip(np.abs(old - new).max(2) * 6, 0, 255).astype('uint8')
        draw.text((10, height + 35), 'ABSOLUTE DIFFERENCE x6', fill='white', font=font)
        canvas.paste(Image.fromarray(difference).convert('RGB'), (0, height + 60))
        mask_overlay = np.repeat((coverage * 255).astype('uint8')[..., None], 3, axis=2)
        mask_overlay[outside] = [255, 0, 0]
        draw.text((width + 10, height + 35), 'EXPLICIT COVERAGE; OUTSIDE A/B IN RED', fill='white', font=font)
        canvas.paste(Image.fromarray(mask_overlay), (width, height + 60))
        args.sheet.parent.mkdir(parents=True, exist_ok=True)
        canvas.save(args.sheet)
        print(f'wrote {args.sheet}')
    if outside_count:
        raise SystemExit('WATER-ONLY PIXEL PROOF FAIL')
    print('WATER-ONLY PIXEL PROOF PASS')


if __name__ == '__main__':
    main()
