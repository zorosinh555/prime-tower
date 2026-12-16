# Prime Tower · Mehsana

Double-click **Start Prime Tower.cmd** on this PC. Keep the console open during your visit. It uses the installed Node.js runtime and a loopback address. Closing the console stops that copy of the website. No internet connection is needed. A recent Chrome or Edge browser with WebGL 2 works best.

## Mobile and laptop Orbit

Use **3D orbit** on the home screen. Drag to rotate and pinch or scroll to zoom. Select a floor, a residence and a room. **Top view** switches to the overhead plan. The lightweight exterior uses a separate mesh and baked materials. Full scene on supported computers loads the complete environment. Phones use 360° room positions. Browsers without suitable GPU support rotate through 48 views of the model, with horizontal movement only.

## Floor selection and access

Selecting a floor from the street or 3D orbit zooms in and separates the building to show a furnished 3D cutaway. On residential levels the lower floors and site stream in after the cutaway. **Isolate** and **Building** switch between these views. The first load includes shader compilation. Reduced motion follows the device setting.

Use **G → Walk inside** for the ground lobby. The room bar scrolls horizontally. Visit Stairs, Arcade, Banquet, Rear access, Play room, Indoor games, Yoga, Gym, Reading, Office, Service, Shops and Shop 01. Walk up both flights from Stairs for the level 01 lobby. Use **Lift** from the walkthrough to choose any level, including B1. The four ground-floor passenger cars have sliding panels. The lift selector moves between levels without continuous shaft travel. Other floors use the toolbar selector.

The 48 apartment doors per residential floor use local hinges, with inward stops between 72° and 85°. The ground level has 44 operable hinged doors plus the four lift openings. Press E near a panel or use the onscreen button. Both floor plans and residences offer **Open doors**. The original source GLBs remain in the archive.

Performance depends on the browser and GPU. Detailed rooms use their full furniture geometry. Floor overviews, distant buildings and fittings use lighter geometry. On touch devices and devices reporting up to 4 GB, the default viewer limits the size of material maps and shadows to reduce memory use. Resolution and lighting stay fixed during camera movement.

## Explore

- Hover or scroll over the street view to light up a level. Click the highlighted strip or a floor number. B1 is the basement. G includes shops and amenities.
- In **3D orbit**, drag to rotate, scroll to zoom and click the building to enter a level.
- In the floor cutaway, select a numbered home. Drag to orbit or use **Top view**. **Open doors** moves the residential door leaves.
- **Walk inside** uses the live mesh. Drag to look, scroll to zoom and move with WASD, arrow keys or the onscreen controls. Press E near a door, tap its prompt or click its panel. Use the room names to jump to another view. Esc goes back.
- **Guided tour** uses 31 panoramas across the two apartment types, shared lift lobby, ground floor and basement. Drag the panorama to pause and look around. Scroll to zoom. **Enter 3D** switches to the corresponding live viewpoint. The view direction and zoom carry over. Two additional entrance views are available under **Walk inside**.
- **Prime Tower - Tour.mp4** is a silent 60-second 1080p presentation using the rendered exterior, plans and camera pans across the room panoramas.

## Neighbourhood

Choose **Site map** on the home screen, or open the local URL ending in `/#site-map`. **Site plan** aligns the view to the marked map, **Aerial** looks back across the two sites and **Meadow** puts the camera beside grass and trees. Scroll to zoom, drag to tilt and right-drag to pan. **3D orbit** returns to the tower and floor controls.

The 1779 × 884 reference image is a positioning guide. One pixel represents approximately 0.5 m. Map left faces the west entrance. The tower stays at its original world origin. The surrounding layout is registered to the tower. Dimensions, tree distribution, road widths and elevations are estimates. This is an illustrative site model, unsuitable for survey or boundary work.

The six blue areas use 44 linked instances from outsideapartment.glb. The red parcel uses two long blocks from underconstructionbuilding.glb. The source files remain unchanged in Downloads. The working meshes are optimized for the scene and share the original UVs and materials. The site and Blender use different levels of detail. Tree shapes and species are illustrative. Template branches, alpha-cut foliage, patches of grass, stones, fields, roads and dirt tracks are combined with local materials from D:/blender texture imp. The dense grass detail in the live viewer is concentrated around the Meadow camera. Distant ground uses a texture synthesized from seamless local surfaces and the field outlines.

In Blender scene 00 select **Map | Site plan**, **Map | Approach** or **Map | Meadow** as the active camera to inspect the site. The orthographic map uses a 2:1 frame. The site is also linked into scene 06. The earlier Walkthrough - Preview.mp4 and old named interior studies predate this neighbourhood. Prime Tower - Tour.mp4 uses the new site.

## Building and apartments

Choose **G → Walk inside → Arcade** for the warm terracotta panels, stone borders, timber soffits, planting and shop fronts. Choose **B1 → Walk inside** for parking with concrete reflections, suspended services, wall lamps and overhead signs. Choose **04 → 404 → Open doors** to see the new hinges. Use **Walk inside** for a furnished home, or **Lobby** from the floor view.

The mesh and materials were built from the project and the local libraries. The supplied reference screenshots have not been used as surfaces. The browser ships byte-identical copies of door.glb, bmwm3.glb, lamborgini.glb and urus.glb. The standard viewer uses optimized copies with the original material maps. For close views from the full source GLBs on a high-memory PC, append `?quality=original` to the local address. Blender links lighter copies. Door dimensions fit the openings, and uniform vehicle scale fits the original bays. The optional original preset adds approximately 137 MB of source models in place of the lighter set. A discrete GPU is recommended.

The selected floor has a full interior. Cutaways retain the lower structure and the site. Live walkthroughs also show the rest of the tower. Only the current level has interactive doors and furnishings. Architectural details, sun direction and lighting are visual interpretations of the reference images.

## Image quality

The 33 views in `site/ultra` are 8192 × 4096 equirectangular views. Each one covers a full 360° sphere. A screen shows only the current field of view. The guided tour renders at up to 2× device pixel density. The 8K label on the tour appears after the native panorama loads. Devices with a smaller texture limit use the 3072 × 1536 set in `site/views`.

**Walk inside** stays in live 3D from the first frame. It uses the same mesh, UVs, texture filtering, exposure and baked lighting while stationary, walking, turning and operating doors. Cycles baked the two residential layouts and common lobby at 256 samples, with another 224 samples for the ground level and basement. Flat faces use padded 3072 × 3072 lighting atlases. Furniture uses filtered vertex illumination. Three.js shades the local PBR surfaces, with planar reflections for apartment mirrors and hardware antialiasing where available. The viewer waits for the maps before revealing the scene.

**Guided tour** uses 17 residential captures from the same lit WebGL model, including the two extra entry viewpoints. Seven more WebGL captures show the arcade, ground floor and basement. Filtering, panorama projection and reflections can change slightly on switching modes. The live model uses simplified meshes and static bounced light, so opening a door does not recompute the indirect light or sun shadows. Glass, metal and mirrors respond to viewing direction. The 360° views use floor 11 as a representative residential level. Live 3D changes the vertical distance to the ground, road, trees and surrounding buildings with the selected level. The distant skyline is illustrative.

The new furniture uses the original colour maps from eight GLBs under D:/furniture all. Both sofas, the teal chair, both beds and the marble table retain their normal and metallic-roughness maps. The lamp and paired wooden tables use the colour-only materials supplied with their models. The clay and patterned clay finishes use toned albedo and OpenGL normal and roughness maps from D:/blender texture imp. The linked plans repeat 72 replacements per floor. The refrigerator comes from fridge2 .glb. A stone and timber console supports the media wall with a planar screen reflection. The laundry has a new diffuser and fill lighting.

The separate local file `Walkthrough - Preview.mp4` shows motion captured from the live model at 1536 × 864 and 30 fps. It uses scripted camera paths and cuts between rooms.

The local project includes a separate `Comparison/index.html` viewer with before and after screenshots from residence 1302. It stays out of the website package. The website ZIP contains the browser tour, launcher, server and this guide. Blender sources and the existing MP4 are separate.

## Blender 5.2

Open **Prime Tower.blend**. In scene 00, Numpad 0 switches to the street camera. F12 uses Cycles. The full tower is demanding on GPU memory. Renders/Studio contains the current named walkthrough stills, three street cameras and four floor plans. Numbered interior JPEGs are earlier studies. Earlier render folders and the Comparison viewer are historical.

| Scene | Contents |
| --- | --- |
| 00 | B1 and ground, linked residential levels 01–14, outer cladding, roof canopies, forecourt and streetscape |
| 01 | Typical furnished floor |
| 02 and 03 | Individual 4 BHK and 3 BHK cutaways |
| 04 | Full-height interiors and room cameras |
| 05 | First-floor garden terraces |
| 06 and 07 | Ground and basement |

The upper floors use linked collections. Changes to shared meshes affect all their instances. Frames 48–92 open residential doors and frames 186–230 close them. In the browser the leaves operate individually. Lifts, shopfronts and balcony glazing are static. The viewer changes levels from the selector. It does not simulate lift travel or provide continuous stair navigation.

## Scope and assumptions

The elevation uses the supplied SPIRAL drawings and perspectives, especially pages 3–5 and 13. Plans on pages 6–12 set the floor count, unit types and terraces. The four corners are mirrored 4 BHK homes and the middle home is 3 BHK. Floor 01 has terraces. Floors 02–14 share their layout. The common space and homes give 70 residential units in total. The older Airy and Spiral studies supply the furnished interiors, basement and podium. No brochure image is a surface or backdrop.

The first residential datum is +4.02 m, the clear ceiling is 3.08 m and the repeated storey height is 3.355 m. Cladding depth, structural sections, stair details, furniture, planting, door swings and surrounding buildings are visual estimates. Interior photography and sky views are representative for each layout. They do not reproduce individual flats' views at different heights. This visualisation is unsuitable for construction measurements. Collision checks in the live walkthrough are approximate. Moving doors can intersect furnishings.

## Sources

- The project was built alongside Airy and Spiral. The original studies are unchanged. The packed model includes 192 images. Rebuilding from Python also needs those sibling source folders and the local asset libraries.
- Textures include local marble, travertine, plaster, fabrics, timber, asphalt and concrete PBR maps. Lighting uses Kloppenheim 05, Kloofendal and Sunny Vondelpark HDR environments from D:/blender texture imp. These and the previous furniture and landscaping sets include Poly Haven, ambientCG, BlenderKit and local model files. Check individual redistribution rights before public hosting.
- The browser uses the local D:/repos/three.js build with its license in site/lib. The floor generator uses D:/repos/2d_3d_blender_mcp. The browser model has reduced meshes, compressed maps, baked interior lighting and environment reflections. The street views are Cycles renders with projected floor regions. The separate orbit view and interactive floor and walk modes render meshes live.
- The video reference informed the sequence of views. The three-bedroom layout uses the furnished option on page 11. The roof follows the Prime Tower elevation.

## Development

Run `node server.mjs` from this folder for a fixed local port of 4193. Serve .gz geometry as raw bytes with no Content-Encoding header. The app inflates the bytes locally.

The website archive is ready to run. Source files under src are for the development workspace. Keep the packed model and its backups before rebuilding. The original build scripts alone generate an earlier design. The room work uses detail_assets.py, residence_detail.py, export.py with --homes-only --studio and the walk_bake.py and walk_pack.py pair. The facade, cars and door pass uses vehicle_assets.py, layout_details.py, finishes.py, architecture.py and finish_tower.py. The latter reads the apartment checkpoint under Backups/Atlas-after-detail. The site pass starts from Backups/Atlas-before-terrain. Run terrain_assets.py with Python, meadow_assets.py in Blender, terrain.py with Python and terrain_blender.py in Blender. The map script uses Pillow, NumPy, SciPy and Shapely. The development workspace contains the local gltfpack executable. The web neighbourhood uses district.js with district.json and district.gz. tower_stills.py accepts Arrival, Elevation, court, Site_plan, Meadow and Approach. Run verify.py on the finished model. Preserve the web material maps when updating exports.

With the server running, Chrome, playwright-core and FFmpeg available, these commands refresh all the panoramas and the archive from Atlas.

```powershell
node src/studio_tour.mjs g03 g04 g14 g10 g05 g11 g12 04 05 06 07 08 09 10 11 12 13 15 17 18 19 20 entry central
python src/movie.py
python src/package_site.py
```
