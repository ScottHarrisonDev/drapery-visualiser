# Calculated folds over cloth simulation

Curtain folds are calculated directly from fabric width, rail width and how far open the curtain is, with a small amount of sway and lag layered on while it moves. We chose this over a full cloth physics simulation because homeowners rely on the view to judge whether a curtain is wide enough, long enough and clears the glass when open, so its shape must follow the entered dimensions exactly. It also has to run smoothly on a mid-range phone.

## Considered Options

- **Full cloth simulation**: more lifelike movement, but heavier on phones, prone to jitter and clipping, and its resting shape would only approximate the entered dimensions.
- **Calculated folds with no secondary motion**: simplest, but opening and closing looks mechanical.

## Consequences

- Sway is cosmetic. It must never change a curtain's resting shape or dimensions.
- Fabric does not react to people, furniture or wind.
- Each new heading needs its own fold calculation.
