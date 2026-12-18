# Punch

Interactive TypeScript, React and Three.js calculator for punching shear in normalweight, nonprestressed slabs. All calculations, file parsing and PDF generation run in the browser. Intended for preliminary engineering review. Independently verify geometry, demand, material properties, reinforcement and the applicable code provisions before design use.

## Run locally

Use a current Node.js release compatible with Vite 7. Tested with Node 26.13.

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5190
npm test
npm run build
npm run preview
```

Open the URL printed by Vite. Serve the production files in `dist/` over HTTP. For a subdirectory use `npm run build -- --base=/your-path/`. A WebGL 2 browser enables 3D. A plan-only view is available without WebGL.

## Build for Re-Tug

Run `npm.cmd ci` on a fresh checkout. Rebuild the Django asset from this directory after calculator changes.

```powershell
npm.cmd test
npm.cmd run build:django
```

The [Webpack configuration](webpack.django.cjs) targets `../RetugSite/re-tug_site` by default. To target another checkout, run `npm.cmd run build:django -- --env site="C:\path\to\re-tug_site"` with the directory containing `manage.py`. The script type-checks the application and writes `blog/static/blog/punch/punch.js` directly into that checkout. This single ES2022 bundle includes the styles, WOFF2 fonts, KaTeX, Three.js, vector PDF export and license notices. The Vite build stays separate.

The Django route is `/punching-shear/`, named `punching-shear`. Its standalone `blog/templates/blog/punch.html` template holds the Re-Tug analytics tag, canonical URL and social metadata. The view, URL, navigation link, template, tests and bundle belong together in the first site release. For later calculator-only changes, review the regenerated bundle in the site checkout. Keep the TypeScript source, Node dependencies and build configuration in the calculator project.

Use the Django environment in the site checkout to run `python manage.py test blog.tests`. The site's existing static collection step hashes and compresses the bundle with WhiteNoise. After a release, check the Punching Shear link and load **Examples → Circular opening · 6 in**. The support should show 117.189 in of effective perimeter and +52.6 psi peak stress.

## Review a connection

1. Enter a calculation name, edition, display units and net factored support actions. Select a shape preset before adjusting its dimensions. X and Y dimensions are full widths. Positive Mx increases positive stress toward +Y and positive My toward +X. Map analysis program signs to this convention first.
2. Set h and the average effective depth d of orthogonal flexural layers. A centered drop adds the entered thickness to both h and d. Its X and Y dimensions precede clipping at free edges. Any support and outer steel perimeter must fit in the thickened region. No automatic reduction of Vu for distributed loading is applied.
3. Enter the actual layout. Rectangular line counts apply to each active face parallel to the named axis. The first and last lines are inset from each end of that face. One line is centered. Circular layouts start at +X, with equal angular spacing. Each row has the same diameter, spacing and number of legs. Stirrups represent single vertical legs. Head sizes and rail bases in the 3D view are schematic.
4. Select a critical section. The arrow diagram shows shear stress on that perimeter. Each arrow starts at zero and scales linearly with the signed stress. Positive stress points toward +Z and negative toward −Z. Plan uses outward and inward arrows to represent the same signs. Hollow circles mark zero crossings. Hover over an arrow or the distance plot to read local stress and the signed difference from direct shear. **Section peak** fits the active path and sizes arrows relative to its largest absolute stress. **All sections** uses a common peak, camera scale and chart axis across sections in the current load case. Turn **Arrows** off for physical-depth bands with local color scales. PDF plots use a zero baseline and a separate scale for each section.
5. Review centroid loads. **Override** freezes all three actions at the selected section centroid. Reset restores automatic transfer. Changing the support shape, location, drop toggle or reinforcement type clears overrides. Recheck any overrides after dimensional edits.
6. **Save** downloads `.punch.json`. **Import** accepts schema version 1. Canonical values are in US units even with SI display. The file stores inputs, overrides, display units and edition. Results are recalculated on import. No autosave. Examples and reset replace the current inputs.
7. **Export PDF** creates an overview and one calculation sheet per section. See the [sample input](output/Studrail.punch.json) and [sample report](output/pdf/Studrail.pdf).

## Slab openings and calculation review

Use **Slab openings → Add opening** to place up to 24 circles or axis-aligned rectangles. Enter center coordinates relative to the support, or use **Radius / angle** for the center distance and counterclockwise angle from +X in degrees. Each hole must clear the support and any modeled free edge. Save files keep the center in Cartesian coordinates. Older files load with no openings.

- The screen for [ACI 318-19 §22.6.4.3](https://www.ocf.berkeley.edu/~chiep/wp-content/uploads/2024/01/CE-123-ACI-318-19.pdf#page=416) and [318-25 §22.6.4.3](https://www.cozing.com.bo/uploads/document/file/17/1743943769.9478.pdf#page=454) uses the shortest clear distance to the support. For clearance less than 4h, two rays from the support center bound the ineffective sector. Circle tangents use the center angle ± asin(radius / center distance). Rectangles use the extreme corner angles unwrapped about the center angle.
- Each perimeter is split at the ray intersections. Overlapping exclusions count once. A remote opening intersecting an extended perimeter removes the actual intersected length. Only retained segments contribute to length, centroid, inertia and point stresses. The model keeps gross spans for γv. Amber shows the exclusions. Stress plots retain distance along the gross path.
- For a centered drop, the support screen uses total thickness. The drop perimeter also includes openings within 4 times the slab thickness of the drop footprint. This is a modeling assumption. Check the applicable loaded area and thickness for each section independently.
- The model removes entire lines that intersect a void allowing for half a bar diameter, then rebuilds the outer polygon. Remaining lines with a first leg in an excluded sector receive no Av credit. These are trial layout assumptions. Verify trimming, head and base clearances, detailing eligibility and load redistribution independently. Recheck any section overrides after changing openings.
- Select **Steps ↓** to see the active perimeter, equations and numerical substitutions. Expand the segment and point tables to trace deductions and signed stress contributions. KaTeX uses US customary values for the equations. Display units apply to the tables. The PDF includes an opening schedule and deductions per section.

Try the [opening file](output/Opening.punch.json) and [PDF](output/pdf/Opening.pdf). In the supplied calcs.app screenshot case, a 6 in diameter hole at (24, 0) with an 18 in square support, d = 12.25 in, 74 kip and zero applied moments yields five segments, b₀ = 117.19 in, centroid X = −0.492 in, My = +3.033 kip·ft and peak stress 52.56 psi. These match the screenshot to displayed precision. Two trial lines conflict with the opening. This comparison covers support geometry and demand only.

A separate user-supplied JORDAHL EXPERT 4.2.2.60 comparison (November 2, 2026, CSA A23.3-04, pp. 4–6) reports 72.9 in and 262.8 psi. Assuming the center is 16 in along the 8 in dimension of the 8 × 14 in support gives 72.946 in and 262.515 psi. The small stress difference remains unresolved. This comparison does not validate an ACI resistance calculation.

## Calculation basis and boundaries

The edition selector identifies ACI 318-19 or ACI 318-25 for reporting and examples. The supported checks use the same US customary expressions in both editions. SI is an exact unit conversion of those equations. Rounded metric-code coefficients are outside this implementation. Consult the licensed edition and local amendments. See [ACI's code resources](https://www.concrete.org/topicsinconcrete/318buildingcodeportal.aspx).

- **Geometry, §§22.6.2 and 22.6.4.** The support and thickness-change paths are d/2 from their respective faces. Interior rectangles have straight sides. Edge and corner supports are flush with the −X and −X/−Y edges. Circular sections use a 360-segment approximation. The wall-end model adopts an open U with a user-selected engaged length along X, cut at the rear face and using edge coefficients. This is an engineering assumption. Determine the load share and investigate other applicable wall sections independently.
- **Outer steel path.** The construction offsets the convex hull of the last leg centers by d/2 along each outward normal, intersects adjacent lines and truncates to the available slab. At a free edge the tip envelope extends to that edge. Check the shortest permissible polygon against the actual stud drawing. Irregular, interrupted, staggered or mixed-length layouts and intermediate changes in spacing are outside scope.
- **Moment transfer, §8.4.** The origin is the support center. Transfer subtracts Vu times the relevant centroid offset from each moment in consistent units. Use the full projected extents for the γv ratios. The x-axis moment uses by/bx, the y-axis moment bx/by. No discretionary increase in γf. Plan inertias integrate over d ds. The reported polar value is Ix + Iy. Jcx, Jcy include the strip depth terms d³ Δy²/(12 L) and d³ Δx²/(12 L) respectively for a segment of length L. Jcxy adds the analogous mixed term to the positive product integral. The coupled two-axis solve is an engineering extension for unsymmetric and nonrectangular paths. Verify independently for corners, circular supports, walls and outer polygons.
- **Strength, §§21.2, 22.6.3 and 22.6.5–8.** φ = 0.75. DCR is max |vu| / φvn with the applicable reinforced upper limit. The maximum across active sections governs. Concrete-only strength takes the least of the three table expressions. Stud-reinforced sections use the corresponding 3√f′c ceiling for the concrete contribution. Stirrups and the outer steel section use a 2√f′c coefficient. The thickness-change section uses concrete-only strength. The steel term uses the exact circular area per leg and fyt limited to 60 ksi. The size reduction is retained outside the reinforcement. The inner λs exception requires explicit confirmation of detailing including stud shaft length ≤ 10 in, sufficient Av/s and no detected detailing warnings.
- **Review flags.** A warning leaves the trial stress calculation visible. A DCR below 1 cannot establish design adequacy if the reinforcement is ineligible. The app screens first offset, radial spacing, first-line separation, stud minimum and stirrup depth limits. Independently verify full spacing and anchorage, minimum reinforcement, cover, clearances, flexural transfer, applicability of drop-panel dimensions, and shaft details. Excludes opening trim design, one-way shear, prestressing, lightweight concrete, earthquake checks, other limit states and load combinations.

## Worked examples and validation

The **Examples** dialog includes a numerical comparison. `tests/engine.test.ts` checks each example in both edition settings. The original publications span multiple editions. Comparisons apply only to the listed quantities.

| Case | Published | Calculated | Evidence |
| --- | ---: | ---: | --- |
| StructurePoint interior peak | 166.7 psi | 166.73 psi | [γf study, ACI 318-14, pp. 6–8](https://structurepoint.org/publication/pdf/The%20Role%20of%20GammaF%20in%20Two-way%20Slab%20Punching%20Shear%20Calculations%20in%20ACI%20318.pdf#page=6) |
| StructurePoint edge peak | 211.9 psi | 211.93 psi | [Same study, pp. 9–10](https://structurepoint.org/publication/pdf/The%20Role%20of%20GammaF%20in%20Two-way%20Slab%20Punching%20Shear%20Calculations%20in%20ACI%20318.pdf#page=9), before increasing γf |
| ACI MNL-17(21) Example 1 peak / design strength | 121 / 206 psi | 120.12 / 206.40 psi | User-provided comparison, Vol. 1 Ch. 6 pp. 104–105 |
| JORDAHL inner peak / vs | 273 / 231.4 psi | 272.06 / 231.45 psi | [US Studrail example, ACI 318-19](https://www.jordahlusa.com/fileadmin/user_upload/jordahl-group-usa_canada/jordahl-usa-documents/Brochures/technical-information/Studrails_US_V5b.pdf#page=12), vs precision from supplied comparison |
| JORDAHL outer perimeter / peak | 284.3 in / 89 psi | 284.34 in / 89.47 psi | [US Studrail p. 14](https://www.jordahlusa.com/fileadmin/user_upload/jordahl-group-usa_canada/jordahl-usa-documents/Brochures/technical-information/Studrails_US_V5b.pdf#page=14), 0.625 in inset inferred from outer dimensions |
| Peikko DSA inner peak / vs | 428.7 / 356 psi | 427.96 / 356.05 psi | User-provided comparison, Select DSA, 2016, pp. 8–12, ACI 318-14 |
| **Peikko outer section, unresolved** | **491 in / 102.4 psi** | **525.18 in / 95.68 psi** | Assumed 3.75 in inset and 7.5 in first offset. The discrepancy is about +7.0% in length and −6.6% in stress. Obtain the original rail coordinates and perimeter construction before relying on this layout. |

The strip depth terms account for the small difference from studies using only plan inertia. The older Peikko example also lacks sufficient information to claim the current size-effect exception. Its outer values are regression checks for the modeled geometry only. The tests for wall ends, drops, circles, corners and stirrups are mathematical and behavioral checks. Independent worked-example validation for those configurations is still needed.

## Implementation

- `src/model.ts` contains the schema, conversions and presets.
- `src/geometry.ts` generates paths and integrates section properties. `src/engine.ts` evaluates stress, resistance and detailing screens.
- `src/openings.ts` computes tangents, member intersections and retained segments. `src/equations.ts` and `src/Review.tsx` provide the calculation review.
- `src/scene.ts` and `src/Viewer.tsx` render the model and linked plot. `src/report.ts` draws vector PDF pages from the same section results.
