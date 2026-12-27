const WEAPON_PENETRATION = [
  "Hits with this Weapon Penetrate #% Fire Resistance",
  "Hits with this Weapon Penetrate #% Cold Resistance",
  "Hits with this Weapon Penetrate #% Lightning Resistance",
];

const MARTIAL = [
  "# to Level of all Melee Skills",
  "# to Level of all Projectile Skills",
  "Loads an additional bolt",
  ...WEAPON_PENETRATION,
];

const CASTER = [
  "# to Level of all Spell Skills",
  "# to Spirit",
  "#% chance for Spell Skills to fire 2 additional Projectiles",
  "Gain #% of Damage as Extra Physical Damage",
  "Gain #% of Damage as Extra Chaos Damage",
  "#% more Spell Damage with Spells that cost Life",
  "Spell Skills have #% increased Area of Effect",
  "# to maximum number of Elemental Infusions",
];

const SHIELD = [
  "#% to all maximum Resistances",
  "#% to maximum Block chance",
  "#% to all Maximum Elemental Resistances",
];

/**
 * Single affixes that can sell an item on their own, as `Stat.ref`, best
 * first. A judgement call, not game data: live prices decide what is shown.
 */
export const JACKPOTS: Readonly<Record<string, readonly string[]>> = {
  "Amulet": [
    "# to Level of all Skills",
    "Aura Skills have #% increased Magnitudes",
    "#% to Quality of all Skills",
    "# to Level of all Spell Skills",
    "# to Level of all Minion Skills",
    "# to Level of all Melee Skills",
    "# to Level of all Projectile Skills",
    "# to Spirit",
  ],
  "Ring": [
    "#% increased Skill Speed",
    "#% increased Cooldown Recovery Rate",
    "#% increased Skill Effect Duration",
  ],
  "Belt": [
    "#% chance for Charms you use to not consume Charges",
    "#% chance for Flasks you use to not consume Charges",
  ],
  "Body Armour": ["# to Spirit"],
  "Helmet": ["# to Level of all Minion Skills"],
  "Gloves": [
    "# to Level of all Melee Skills",
    "# to Level of all Projectile Skills",
    "#% increased Attack Speed",
  ],
  "Focus": ["# to Level of all Spell Skills"],
  "Quiver": ["# to Level of all Projectile Skills"],
  "Sceptre": ["#% increased Spirit", "# to Level of all Minion Skills"],
  "Wand": CASTER,
  "Staff": CASTER,
  "Buckler": SHIELD,
  "Shield": SHIELD,
  "Targe": SHIELD,
  "CrestShield": SHIELD,
  "One Hand Mace": MARTIAL,
  "Two Hand Mace": MARTIAL,
  "One Hand Axe": MARTIAL,
  "Two Hand Axe": MARTIAL,
  "One Hand Sword": MARTIAL,
  "Two Hand Sword": MARTIAL,
  "Claw": MARTIAL,
  "Dagger": MARTIAL,
  "Spear": MARTIAL,
  "Flail": MARTIAL,
  "Warstaff": MARTIAL,
  "Talisman": MARTIAL,
  "Bow": ["#% increased bonuses gained from Equipped Quiver", ...MARTIAL],
  "Crossbow": ["Attacks Chain an additional time", ...MARTIAL],
};
