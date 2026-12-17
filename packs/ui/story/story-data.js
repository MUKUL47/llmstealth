// Story text for the mock. Strings are copied from content/story (src names the file and key);
// draft:true marks text written for this mock that is not in content/story yet.
// A .js file and not .json so the page also opens from file:// without a server.
window.STORY = {
  tokens: { company: "Tidewell", agency: "Halyard Office" },
  motif: "Count the exits.",
  chapter: {
    id: "c1", n: 1, title: "Night Shift",
    task: "Take the off-book records from the Harbour Street office for Pellam & Strand.",
    src: "campaign.json c1",
    contracts: [
      { ref: "HO-0100", title: "Carbon Copy", note: "prologue" },
      { ref: "HO-0101", title: "Open Plan" },
      { ref: "HO-0102", title: "Dead Hours" },
      { ref: "HO-0103", title: "Records Vault" }
    ]
  },
  contracts: {
    "HO-0100": {
      ref: "HO-0100", title: "Carbon Copy", level: "harbour-4",
      location: "Harbour Street office, floor 4",
      client: { name: "Halyard Office", presentedAs: "Internal. Consider it an interview." },
      summary: "Take the cheque stub book from the manager's office.",
      drop: { kind: "ticket", text: "A dry-cleaning ticket, pinned inside a coat you never owned.", src: "strings harbour4.drop" },
      dossier: [
        "Two guards. One walks the corridor, one sits by a side door.",
        "Manager's office is locked. The keycard lives on a desk.",
        "Fire stair is the way out. Its alarm is off since March."
      ],
      finish: "Escape with the stub book",
      fee: 2000,
      bonuses: [
        { star: 2, kind: "ghost", text: "Nobody sees you", amount: 600 },
        { star: 3, kind: "allOptional", text: "Read the backup log", amount: 400 }
      ],
      handler: "Bring the book. What it says is not part of the contract.",
      field: "Someone keeps the manager's office out of the nightly backup.",
      reread: { kind: "blankLine", pencil: "A FOURTH LINE, LEFT BLANK.", draft: true },
      briefing: [
        "Your first contract. Consider it an interview.",
        "{company} facilities, Harbour Street, floor 4.",
        "The manager keeps a cheque stub book. Bring it to me.",
        "Count the exits."
      ],
      objectives: [
        { text: "Take the stub book from the manager's office" },
        { text: "Leave by the fire stair" },
        { text: "Read the backup log on the server room terminal", optional: true }
      ],
      debrief: [
        "The stubs are all the same amount. You noticed. Good.",
        "Interview over. You are on the books. Ours, for now."
      ],
      receipt: {
        ghost: "Nobody saw you. I will remember it for both of us.",
        nonLethal: "Everyone on floor 4 went home. The file notes it.",
        lethal: "Your file opens longer than most."
      },
      // the twist seed: the payer remits the stub amount, the operative is paid less, the gap has no line
      remitted: 4800,
      tallyLine: { text: "REMITTED {remitted}. PAID {paid}. THE GAP HAS NO LINE.", src: "strings harbour4.receipt.tally" }
    },
    "HO-0101": {
      ref: "HO-0101", title: "Open Plan", level: "c1-l1",
      location: "Harbour Street office, floor 4",
      client: { name: "Pellam & Strand", presentedAs: "Audit firm acting for minority shareholders" },
      summary: "Take the data drive from the records room.",
      drop: { kind: "locker", text: "A gym locker, number 101. The padlock was already open.", draft: true },
      dossier: [
        "Harbour Street office, floor 4. Empty after nine.",
        "Drive is labelled \"Q3 reconciliation\".",
        "No guards. One cleaner, headphones on, works late."
      ],
      finish: "Escape with the drive",
      fee: 3000,
      bonuses: [
        { star: 2, kind: "time", text: "Finish in under 90 s", amount: 800 },
        { star: 3, kind: "allOptional", text: "Find all 3 data chips", amount: 1200 }
      ],
      handler: "The client asked for a drive, not a reason.",
      field: "Someone hid chips around the floor. Worth a look.",
      reread: { kind: "client", pencil: "WHICH SHAREHOLDERS?", draft: true },
      briefing: [
        "Offices are empty after nine. One cleaner works late.",
        "A keycard sits on a desk near the printer.",
        "It opens the records room. Take the data drive, then go.",
        "Count the exits."
      ],
      objectives: [
        { text: "Take the data drive from the records room" },
        { text: "Leave by the lobby stairs or the fire exit" },
        { text: "Find the hidden data chips (3)", optional: true }
      ],
      debrief: [
        "Clean. The cleaner kept the headphones on. Good.",
        "Payment follows. Keep the receipt."
      ],
      receipt: {
        ghost: "No file to speak of. Good.",
        nonLethal: "Everyone went home. The file notes it.",
        lethal: "The file is longer tonight."
      },
      remitted: 9600,
      tallyLine: { text: "9,600. TWO OF THE SAME NUMBER.", src: "levels/c1-l1 ledger.tally" }
    }
  },
  items: {
    stubBook: "Carbon stubs. Every one paid to Tern Works. Every one 4,800.00.",
    stubBookLast: "The last stub is signed and blank. A signature waiting for a number.",
    keycardH4: "Facilities keycard. Tag says 'G. Haskett'. Someone drew a moustache on him.",
    keycardL1: "Level 2 access. Name tag says 'R. Bell, Records'.",
    drive: "Labelled 'Q3 reconciliation'. Nobody labels a boring thing this carefully.",
    chip: "A chip taped under a desk. Someone hid it badly, or on purpose."
  },
  notes: {
    keycard: "Gil's card. Back in his drawer by 7 or he counts the pens again.",
    whiteboard: "DAYS SINCE LAST AUDIT: 412. Someone has crossed it out: 413.",
    phone: "While you were out: Tern Works rang. Same amount. Said you'd know.",
    crate: "TERN WORKS - MAINTENANCE SUPPLIES. Light as air. Invoiced as full.",
    stairSign: "FIRE EXIT. DOOR ALARMED. Underneath, in biro: it isn't."
  },
  terminal: "BACKUP EXCLUDE: MGR-04. Requested by: Tern Works maint. Approved: auto.",
  cast: {
    brannock: { name: "Brannock", bark: "Forty-one steps. It was forty last night. Who moved the wall?" },
    kestle: { name: "Kestle", bark: "Sit long enough and the building tells you everything." },
    noor: { name: "Noor", bark: "Eighty-one percent. Come on. Come on." }
  },
  radio: {
    stair: { text: "Stair door. Read the sign, then ignore it.", draft: true }
  }
};

// Floor 4 of game/maps/harbour-4.json, trimmed to what the still needs: rooms, edge walls, doors, props.
window.FLOOR4 = {
  w: 24, h: 16,
  rooms: [
    ["open-plan", "Open plan", "office", 0, 0, 14, 9, true],
    ["manager", "Manager", "office", 14, 0, 10, 6, false],
    ["corridor", "Corridor", "corridor", 0, 9, 14, 2, true],
    ["hall", "Hall", "corridor", 14, 6, 5, 5, true],
    ["server", "Server", "server", 19, 6, 5, 5, true],
    ["break-room", "Break room", "lounge", 0, 11, 9, 5, true],
    ["storage", "Storage", "storage", 9, 11, 6, 5, true],
    ["fire-stair", "Fire stair", "stairwell", 15, 11, 9, 5, true]
  ],
  edges: [
    [0,0,24,"h"],[0,16,24,"h"],[0,0,16,"v"],[24,0,16,"v"],[0,9,3,"h"],[4,9,6,"h"],[11,9,3,"h"],
    [14,0,2,"v"],[14,3,6,"v"],[14,6,2,"h"],[17,6,7,"h"],[19,6,1,"v"],[19,8,3,"v"],[0,11,4,"h"],
    [5,11,7,"h"],[13,11,4,"h"],[18,11,6,"h"],[9,11,3,"v"],[9,15,1,"v"],[15,11,2,"v"],[15,14,2,"v"]
  ],
  // [x, y, rot, id, open, locked]
  doors: [
    [3,9,180,"door-open-plan-w",1,0],[10,9,180,"door-open-plan-e",1,0],[14,2,90,"door-manager-side",0,0],
    [16,6,180,"door-manager",0,1],[19,7,90,"door-server",1,0],[4,11,180,"door-break",1,0],
    [12,11,180,"door-storage",1,0],[17,11,180,"door-stair",1,0],[9,14,90,"door-break-storage",0,0],
    [15,13,90,"door-storage-stair",0,0]
  ],
  props: [
    ["desk.monitor",4,1,180],["desk.basic",6,1,180],["desk.basic",4,2,0],["desk.monitor",6,2,0],
    ["partition",4,2,0],["partition",6,2,0],["chair",5,0],["chair",6,0],["chair",5,3],["chair",6,3],
    ["desk.basic",9,1,180],["desk.monitor",11,1,180],["desk.monitor",9,2,0],["desk.basic",11,2,0],
    ["partition",9,2,0],["partition",11,2,0],["chair",10,0],["chair",11,0],["chair",10,3],["chair",11,3],
    ["partition",4,6,0],["partition",6,6,0],["desk.basic",4,6,0],["desk.monitor",6,6,0],["chair",5,7],["chair",6,7],
    ["desk.monitor",11,6,270],["chair",12,6],["bin",3,3],["bin",12,3],["bin",8,7],["printer",2,0],
    ["plant",13,6],["plant",8,6],["plant",2,4],["shelf",0,2,90],["cooler",13,8],["sofa",16,0,0],["table",16,1],
    ["desk.monitor",20,2,270],["chair",21,2],["chair",18,2],["chair",18,3],["bin",21,4],["shelf",21,5,0],
    ["plant",23,5],["plant",14,0],["plant",14,6],["crate",18,10],["plant",0,9],["crate",7,9],["bin",12,9],
    ["rack",23,6],["rack",23,8],["rack",23,10],["rack",21,7],["rack",21,9],["sofa",1,15,180],["bin",3,15],
    ["table",5,13],["chair",6,12],["chair",5,14],["chair",4,13],["chair",7,13],["cooler",8,11],["plant",0,11],
    ["shelf",0,12,90],["plant",8,15],["shelf",10,15,0],["shelf",14,14,90],["crate",9,12],["crate",10,12],
    ["crate",9,13],["crate",11,13],["crate",12,13],["crate",13,15],["sofa",17,15,180],["plant",15,15],
    ["plant",20,15],["crate",15,11],["shelf",19,11,0],["cabinet",0,7,90],["cabinet",23,1,90],["cabinet",18,9,90],
    ["terminal",20,10],["stairs",22,12]
  ],
  lamps: [[5,2],[10,2],[10,6],[5,6],[17,2],[21,2],[3,9],[10,9],[16,8],[4,13],[13,12],[19,13],[22,11]]
};
