# The harbour engine measured (27 Dec 2026, asked for by Gilles on T-012)
Photograph: NZR F 223, about 1908, Godber Collection (public domain), `../ref-nzr-f223-godber-c1908.jpg`. Scale from the two written sizes of the class: wheelbase 3.20 m, wheels 0.914 m (H-080). `s.py` solves the camera level, with free height of the picture's middle (`tools/measure/camera.py` on main alone did not settle: too little of the engine's far side shows). 44 marks, all but one within 1.5 of the claimed error. One engine of 88 from seven builders: others may differ in cab and tank.
Heights above the rail. Lengths from the smokebox end, where game and photograph agree.

| Size | Game | Photograph | Off |
|---|---|---|---|
| Length over buffers, wheelbase, wheels | 7.10, 3.20, 0.914 | written: the same | right |
| Chimney top | 3.43 | 3.44 +- 0.04 | right |
| Tank, length | 2.50 | 3.19 +- 0.06 | 0.69 too short (stops short of the cab) |
| Tank, top / lower edge | 2.43 / 1.38 | 2.27 / 1.52 +- 0.02 | 0.30 too deep |
| Running plate, top | 1.03 | 0.88 +- 0.02 | 0.14 too high |
| Cab roof, middle / eave | 3.33 / 3.10 | 3.00 / 2.77 +- 0.03 | 0.32 too high |
| Middle of the wheelbase | | | 0.52 +- 0.04 too far back |
| Tank and cab, width | 1.96, 2.20 | about 1.5 to 1.6 | probably too wide; a side view does not settle it, a front view is needed |

Wagons (H-081): length 5.33 and width 2.08 are written sizes and right. Side height 0.72: 234 cubic feet over 15 x 6 ft 10 in gives 0.70, right. Wheelbase 2.74, floor 1.0 and wheels 0.76 have no source yet.
Overlay: `engine-overlay.jpg` (red game, green photograph). `python3 s.py` then `python3 ov.py` from a folder with the photograph.
