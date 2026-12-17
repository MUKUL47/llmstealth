# 03 Stealth actions and paired animations

Markers: **[verified]** read this session; **[vendor]** from a mocap vendor blog, indicative only; **[ours]** our design choice built on the sources.

## Rules we adopt

1. **Clip list for the built scope** (names are ours; categories come from the vendor guide and CC0 libraries):
   - Locomotion: `idle`, `walk`, `sneak`, `run`, `crouch_idle`, `crouch_walk`, `look_around` (exists).
   - Cover / peek: `wall_press_idle`, `peek_L`, `peek_R` (lean from wall-press or corner), `cover_enter`, `cover_exit`. [vendor list: snap-to-cover, idle-in-cover, lean-peek, corner peek, wall-press]
   - Hide: `hide_enter_<spot>`, `hide_idle`, `hide_exit_<spot>` for closet/crate/desk. [vendor: enter/exit transitions + breathing idle]
   - Interact: `door_open_push`, `door_open_pull`, `pickup_floor`, `pickup_table`, `use_terminal`, `lockpick`. [ours; vendor lists lockpick/hack]
   - Distraction: `throw_underarm` (coin/bottle). [vendor]
   - Takedown: `takedown_back_attacker` + `takedown_back_victim` (paired), later front/side variants. [vendor: 4–8 variants typical]
   - Body: `drag_body_attacker` + `drag_body_victim` (limb-grab drag, paired, cyclic), `deposit_body` + victim. [vendor]
   - Guard reactions: `suspicious_turn`, `alert_draw`, `investigate_look`. [vendor: 3 detection states, 3–5 investigation variants]
2. **Peek/lean is a short additive or base clip with fast in/out:** idle → peek in ≤ 4–6 frames at 30 fps, hold, return. [vendor]
3. **Paired clips are authored in one shared scene space.** Both clips have the same fps, the same frame count, and frame 0 at the same instant. The victim's `root` at frame 0 is the scene origin; the attacker's `root` at frame 0 is stored as an offset from it (`pairedWith`, `alignment: {translation, yawDeg}`). This is the model used by Unreal's Contextual Animation (a scene asset with roles, a primary role, and precomputed alignment tracks). [verified structure; our field names]
4. **Runtime alignment = move the attacker, not the victim:** place/warp the attacker to `victim.world × alignment offset` during a short warp window that begins at the clip start and ends before the contact frame (Unreal Motion Warping: window ends at the moment of the strike; warp targets are named sync points; root motion must exist on the warped clip). [verified]
5. **Sync points are named events in the clip, not guessed times:** e.g. `grab` (contact), `release`, `body_down`. Both clips in a pair list the same event names at the same frame. [ours, based on Motion Warping sync-point naming]
6. **Author takedowns from at least the back; add side angles before adding new kinds** — vendor notes studios pre-author several approach angles to avoid the "magnetic snap" look. [vendor]
7. **Drag body is a cycle pair:** attacker walks backwards with the victim's root following at a fixed offset; both loops share cycle length and start phase. Speed is slow tier (≤ crouch-walk speed, ours). [ours]
8. **Doors and pickups use a hand target:** each interactable prop exposes a socket node (`socket_handle`, `socket_grip`) and the clip lists the hand bone and the contact frame; the runtime aligns the character to a stand point on the prop (`stand_<name>` node) before playing. [ours; follows rule 4 pattern]

## Numbers

| Item | Value | Source |
|---|---|---|
| Takedown variants per title | 4–8 (AAA 20+) | mocaponline [vendor] |
| Detection states | 3 (unaware, suspicious, alert) | mocaponline [vendor] |
| Detection state transition | 1–2 s | mocaponline [vendor] |
| Investigation variants per guard | 3–5 | mocaponline [vendor] |
| Peek transition | ≤ 4–6 frames at 30 fps | mocaponline [vendor] |
| Stealth movement tiers | 4 (slow walk, crouch walk, fast crouch, sprint) | mocaponline [vendor] |

## Sources

- https://mocaponline.com/blogs/mocap-news/stealth-game-animation-design : clip categories and the numbers above (vendor blog, indicative).
- https://dev.epicgames.com/documentation/en-us/unreal-engine/motion-warping-in-unreal-engine : warp windows, sync point / warp target names, window ends at strike, rotation modes.
- https://forums.unrealengine.com/t/motion-warping-inconsistent-results-bug/231749 : warping needs root motion on the clip (community).
- https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/ContextualAnimSceneAsset : roles asset, primary_role, precompute_alignment_tracks, alignment per section/set/track/warp point. The forum notes the plugin is experimental.
- https://gamedeveloper.com/design/video-animating-the-spy-fantasy-in-i-splinter-cell-blacklist-i- : Splinter Cell Blacklist animation talk exists (content not read).
