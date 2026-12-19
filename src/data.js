// Single source of truth for the interface.
// Provisional concept values based on the project brief and the AquaDeus
// Instructor Handbook (CGU Robotics Club, November 2026). The handbook defines
// the training baseline and safety rules, but gives no outer-hull shape, verified
// dimensions, component selection or depth rating.

export const COMPONENTS = [
  {
    id: 'hull',
    index: '01',
    name: 'Torpedo Outer Hull',
    short: 'Torpedo hull',
    meta: 'Streamlined shell · clear nose',
    swatch: '#a7b4be',
    function:
      'Encloses the whole ROV in one smooth, slender torpedo shape. It guides water around the internal parts and should make less water resistance than the earlier open frame.',
    dimensions:
      'Shell ≈ 196 × 104 × 104 mm (L × W × H): a 56 mm forward blend, a 74 mm cylindrical middle, a 46 mm tapered stern and a 20 mm deep clear nose window. With the stern thrusters the model is ≈ 238 × 104 × 107 mm (length / diameter ≈ 2.3), excluding the tether. Maximum frontal area ≈ 85 cm².',
    material:
      'Satin-anodised 6061-T6 aluminium or composite outer hull with a clear optical nose window, flush seams, tunnel grilles and low-profile stainless fasteners (proposed). The hull is a fairing, not a verified pressure vessel. Sealing and depth rating are not designed or verified.',
    mounting:
      'Surrounds the internal chassis. The frame, electronics enclosure, camera, buoyancy, ballast and vertical thruster sit inside it. The two horizontal thrusters pass through the stern. The tether clamp sits on top near the stern.',
    note:
      'Lower water resistance is a design aim only. The smooth hull has no open frame, boxy floats or large flanges facing the flow, but no flow simulation, drag coefficient or towing test has been done. Use Cutaway or hide the hull to inspect the parts inside. The handbook treats the pressure boundary as safety-critical; a real hull would need engineered joints, window retention and flood testing.'
  },
  {
    id: 'frame',
    index: '02',
    name: 'Internal Tubular Chassis',
    short: 'Internal chassis',
    meta: 'X-braced tube · inside hull',
    swatch: '#8b98a2',
    function:
      'Carries the electronics bay, buoyancy pods, ballast and thruster mounts inside the outer hull and keeps them in line.',
    dimensions:
      'Tubular chassis ≈ 93 × 58 × 53 mm overall (L × W × H), with a rail span of ≈ 86 mm. Main rails Ø ≈ 4.4 mm, crossbars Ø ≈ 3.6 mm and diagonal braces Ø ≈ 2.6 mm.',
    material:
      'Dark graphite-anodised aluminium tube with aluminium corner nodes, saddle posts and stainless fasteners (proposed).',
    mounting:
      'Inside the hull on internal mounting points. Two raised saddle posts under the electronics-bay clamp bands carry the bay above the vertical-thruster tunnel. The ballast tray sits below the chassis.',
    note:
      'The handbook describes a modular PVC frame and treats it as structure, not as a pressure vessel. This enclosed layout is a provisional idea for a low-resistance shape. Tube sizes, joints and load paths must be revised once the final mass and loads are known.'
  },
  {
    id: 'thruster-left',
    index: '03',
    name: 'Left Horizontal Thruster',
    short: 'Thruster · left stern',
    meta: 'Port · stern pod · axis along X',
    swatch: '#2b6f9e',
    function:
      'Pushes the ROV forward or backward along the longitudinal axis. It also works with the right thruster to turn the ROV by differential yaw.',
    dimensions:
      'Duct Ø ≈ 36.6 mm × 30 mm long, ≈ 39.4 mm over the clamp bands. Motor pod Ø ≈ 13 mm. Five-blade propeller Ø ≈ 28 mm. Overall thruster length ≈ 53 mm.',
    material:
      'Dark blue anodised or coated duct and motor pod, stainless shaft and polymer propeller (proposed). Sealing is not selected or verified.',
    mounting:
      'Port side of the stern, on the lower half of the hull, with the duct passing through the flat stern cap. The propeller axis is parallel to X, so thrust acts forward and backward. A trim collar sits at the hull exit.',
    note:
      'The two horizontal thrusters provide forward/reverse motion and differential yaw, as in the handbook baseline. Propeller spin in this viewer is for demonstration only. No thrust, torque or motor data is claimed.'
  },
  {
    id: 'thruster-right',
    index: '04',
    name: 'Right Horizontal Thruster',
    short: 'Thruster · right stern',
    meta: 'Starboard · stern pod · axis along X',
    swatch: '#2b6f9e',
    function:
      'Pushes the ROV forward or backward along the longitudinal axis. With the left thruster it gives forward/reverse motion and differential yaw.',
    dimensions:
      'Duct Ø ≈ 36.6 mm × 30 mm long, ≈ 39.4 mm over the clamp bands. Motor pod Ø ≈ 13 mm. Five-blade propeller Ø ≈ 28 mm. Overall thruster length ≈ 53 mm.',
    material:
      'Dark blue anodised or coated duct and motor pod, stainless shaft and polymer propeller (proposed). Sealing is not selected or verified.',
    mounting:
      'Starboard side of the stern, mirroring the left unit. The duct passes through the flat stern cap and the propeller axis is parallel to X. A trim collar sits at the hull exit.',
    note:
      'The two stern propellers are shown counter-rotating. Differential thrust produces yaw; this is a configuration choice, not a tested control law.'
  },
  {
    id: 'thruster-vertical',
    index: '05',
    name: 'Central Vertical Tunnel Thruster',
    short: 'Thruster · vertical tunnel',
    meta: 'Centreline tunnel · axis along Y',
    swatch: '#2b6f9e',
    function:
      'Produces upward and downward thrust through a vertical tunnel in the hull. It changes depth and works against the buoyancy pods.',
    dimensions:
      'Duct Ø ≈ 36.6 mm × 30 mm long, ≈ 39.4 mm over the clamp bands. Motor pod Ø ≈ 13 mm. Five-blade propeller Ø ≈ 28 mm. Overall thruster height ≈ 54 mm. The hull grilles have ≈ Ø 29 mm clear openings.',
    material:
      'Dark blue anodised or coated duct and motor pod, stainless shaft and polymer propeller (proposed). Sealing is not selected or verified.',
    mounting:
      'Inside the hull on the vertical centreline at x ≈ +22 mm from the model centre, below the electronics bay. Four tie rods carry it from the tunnel walls. The propeller axis is vertical (Y).',
    note:
      'In the assembled view only the top and bottom tunnel grilles show. Turn on Cutaway to see the thruster unit inside. The tunnel grilles, tie rods and seals are provisional. No vertical thrust, dive-rate or depth-hold figure is claimed.'
  },
  {
    id: 'enclosure',
    index: '06',
    name: 'Electronics Enclosure (Torpedo Canister)',
    short: 'Electronics enclosure',
    meta: 'Torpedo canister · inside hull',
    swatch: '#a9b5bd',
    function:
      'Houses and protects the control electronics, power distribution and their connections inside one torpedo-shaped canister. It sits inside the outer hull, above the vertical-thruster tunnel.',
    dimensions:
      'Canister ≈ 94 × 23 × 23 mm (L × W × H), or ≈ 100 mm long with the tail service port. It has a 12 mm rounded nose, a 51 mm cylindrical middle and a 31 mm tapered tail cone. It is carried inside the outer hull, not on top of it.',
    material:
      'Satin-anodised 6061-T6 aluminium nose/body and tail cone with a flush service joint, low-profile stainless fasteners and O-ring seals at the joint and tail cap (proposed). Sealing and depth rating are not designed or verified.',
    mounting:
      'Inside the hull on the centreline, held by two round aluminium clamp bands onto the chassis saddle posts at model x ≈ -40 mm and +290 mm. The canister tail sits in the tapered stern and its nose points toward the camera.',
    note:
      'The outer hull is only a fairing. This inner canister is the intended pressure boundary for the electronics, but its seals, wall thickness and pressure performance are not designed or verified. Use Cutaway or hide the outer hull to see it.'
  },
  {
    id: 'internals',
    index: '07',
    name: 'Internal Electronics',
    short: 'Internal electronics',
    meta: 'Raspberry Pi · MCU · ESC',
    swatch: '#4f9c72',
    function:
      'Concept layout of the control and power electronics: a Raspberry Pi board, a microcontroller board, ESC/control boards, a power distribution board and internal wiring.',
    dimensions:
      'Representative boards fit inside the model canister on a ≈ 51 × 11 mm carrier tray. This is a visual layout, not a mechanical fit check for a physical Raspberry Pi.',
    material:
      'FR-4 circuit boards with plated connectors, aluminium heat sinks, electrolytic capacitors and PVC-insulated wires (representation).',
    mounting:
      'On short standoffs and a carrier tray inside the torpedo canister. Switch on Cutaway or hide the outer hull and canister shells to inspect them.',
    note:
      'Board shapes are symbolic. The handbook assigns the Pi to ROS 2, networking, camera and logging, and the microcontroller to ESC signaling and watchdog safety. No board model, connector standard, pinout, thermal design or sealing method has been selected.'
  },
  {
    id: 'camera',
    index: '08',
    name: 'Forward Inspection Camera',
    short: 'Camera',
    meta: 'Nose window · forward facing',
    swatch: '#4fb4e8',
    function:
      'Gives the operator a forward view through the clear nose window. The camera sits on the centreline so its view matches the direction of forward travel.',
    dimensions:
      'Camera module Ø ≈ 20 mm over the bezel × 25 mm long. Optical aperture Ø ≈ 14.4 mm. The clear hull nose window is ≈ Ø 70 mm at its base and ≈ 20 mm deep.',
    material:
      'Anodised aluminium housing, bezel and saddle clamp with a dark optical glass dome. The hull nose window is clear glass (proposed). No pressure rating or waterproofing is verified.',
    mounting:
      'On the centreline inside the nose, behind the clear hull window, on an aluminium saddle clamp and two radial brackets fixed to the nose structure. The lens faces forward (+X). A short cable runs back toward the electronics bay. In the assembled view the camera sits inside the hull behind the window.',
    note:
      'The clear nose window and dark lens dome are visual representations, not optical or pressure design. Window thickness, retention, sealing and optical quality are not engineered. The handbook warns that end caps, windows and seals determine enclosure performance.'
  },
  {
    id: 'buoyancy',
    index: '09',
    name: 'Buoyancy Modules',
    short: 'Buoyancy pods',
    meta: '2 × internal foam pods',
    swatch: '#f5a11c',
    function:
      'Provide upward buoyant force to balance the ROV weight and keep the vehicle upright when it is trimmed.',
    dimensions:
      'Two symmetric pods, each ≈ 48 × 12 × 7 mm (L × W × H), inside the upper left and right sides of the hull, inboard of the hull wall.',
    material:
      'Yellow closed-cell foam or syntactic buoyancy block (proposed), retained by anodised aluminium straps and carried by short posts.',
    mounting:
      'Inside the hull, above the frame rails and to each side of the electronics canister. Two aluminium straps per pod wrap the foam. In the assembled view the hull hides the pods.',
    note:
      'Buoyancy volume, foam grade and net buoyancy have not been calculated. The handbook requires a displaced-volume estimate and a buoyancy worksheet. Placement is symmetric to keep roll trim neutral.'
  },
  {
    id: 'ballast',
    index: '10',
    name: 'Ballast Assembly',
    short: 'Ballast',
    meta: 'Low inside hull · 3 steel blocks',
    swatch: '#58626a',
    function:
      'Adds concentrated weight low on the centreline to lower the centre of gravity and help the ROV stay upright and stable in pitch and roll.',
    dimensions:
      'Three steel blocks, each ≈ 13 × 38 × 10 mm; total ≈ 40 × 38 × 10 mm on a 52 × 44 mm carrier tray.',
    material:
      'Mild or stainless steel blocks on an anodised aluminium tray with stainless fasteners (proposed).',
    mounting:
      'Inside the bottom of the hull on the centreline, below the internal chassis. The tray sits low inside the circular hull bottom with clearance to the shell.',
    note:
      'Block size and mass are placeholders. Final ballast must come from weighed components and a buoyancy calculation, and the ROV must be trimmed in water. Use Cutaway to see it inside the hull.'
  },
  {
    id: 'tether',
    index: '11',
    name: 'Tether and Strain Relief',
    short: 'Tether',
    meta: 'Rear upper · hull clamp',
    swatch: '#6b7480',
    function:
      'Carries power, commands and camera data between the ROV and the operator. The gland seals the entry point and the clamp takes pull loads off the connector.',
    dimensions:
      'Model cable Ø ≈ 4.4 mm, shown cut off after ≈ 160 mm for clarity. Displayed tether length is not a real operating length.',
    material:
      'Black polyurethane-jacketed tether (shown as a solid cable), rubber strain-relief boot, aluminium clamp block and stainless fasteners (proposed).',
    mounting:
      'On top of the hull near the stern, forward of the propeller discs. A bolted saddle clamp holds an aft-facing gland. An aluminium strain-relief arm and P-clip grip the cable before it curves up and away behind the ROV.',
    note:
      'The model shows a single cable for clarity. Conductor count, bend radius, connector type, length and pull strength are not defined. The handbook says strain relief, not the gland, must take tether pull.'
  }
];

export const COMPONENT_BY_ID = Object.fromEntries(COMPONENTS.map((c) => [c.id, c]));

// Camera presets, in model units (1 unit = 100 mm). X forward, Y up, Z starboard.
export const VIEWS = {
  iso: {
    label: 'ISO',
    title: 'Isometric',
    position: [3.3, 2.35, 3.3],
    target: [0.0, -0.06, 0]
  },
  front: {
    label: 'FRONT',
    title: 'Front',
    position: [5.2, 0.06, 0],
    target: [0.0, -0.06, 0]
  },
  rear: {
    label: 'REAR',
    title: 'Rear',
    position: [-5.2, 0.08, 0],
    target: [0.0, -0.06, 0]
  },
  left: {
    label: 'LEFT',
    title: 'Left side',
    position: [0, 0.02, -5.2],
    target: [0.0, -0.06, 0]
  },
  right: {
    label: 'RIGHT',
    title: 'Right side',
    position: [0, 0.02, 5.2],
    target: [0.0, -0.06, 0]
  },
  top: {
    label: 'TOP',
    title: 'Top',
    position: [0, 6.2, 0.002],
    target: [0.0, -0.06, 0]
  }
};

export const SPECS = [
  { label: 'Model envelope', value: '≈ 238 × 104 × 107 mm', note: 'Excl. tether · length / diameter ≈ 2.3' },
  { label: 'Vehicle shape', value: 'Enclosed torpedo hull', note: 'Smooth shell around the full ROV' },
  { label: 'Hull size', value: 'Ø 104 mm · 196 mm shell', note: 'Frontal area ≈ 85 cm² · drag not tested' },
  { label: 'Thrusters', value: '2 stern + 1 vertical tunnel', note: 'Differential yaw · no lateral strafe' },
  { label: 'Electronics', value: 'Raspberry Pi + MCU + ESCs', note: 'Inside canister · Pi: ROS 2 · MCU: ESCs + watchdog' },
  { label: 'Electronics bay', value: 'Torpedo canister · 94 mm', note: 'Inside hull · pressure boundary unverified' },
  { label: 'Camera', value: '1 forward · clear nose window', note: 'Provisional optics · not pressure rated' },
  { label: 'Buoyancy', value: '2 internal foam pods', note: 'Volume not sized' },
  { label: 'Ballast', value: '3 steel blocks · low', note: 'Mass not calculated' },
  { label: 'Tether', value: 'Rear-upper · strain-relieved', note: 'Length not defined' },
  { label: 'Depth rating', value: 'Not specified', note: 'Not designed or verified', alert: true },
  { label: 'Mass in air', value: 'Not calculated', note: 'Weigh the prototype', alert: true }
];
