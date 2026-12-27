export interface ItemClassRules {
  /** Affixes buyers pay for, as `Stat.ref`. */
  valued: ReadonlySet<string>;
  /** The item is unsellable at Divine prices without this affix. */
  required?: string;
  /** Defaults to 2. */
  minStrongAffixes?: number;
  bone: "Jawbone" | "Rib" | "Collarbone";
  /** Omens that guarantee a lord's affix only work on weapons and jewellery. */
  hasLordOmens?: boolean;
}

const RESISTANCES = [
  "#% to Fire Resistance",
  "#% to Cold Resistance",
  "#% to Lightning Resistance",
  "#% to Chaos Resistance",
  "#% to all Elemental Resistances",
];

const ATTACK_DAMAGE = [
  "Adds # to # Physical Damage to Attacks",
  "Adds # to # Fire damage to Attacks",
  "Adds # to # Cold damage to Attacks",
  "Adds # to # Lightning damage to Attacks",
];

const EXTRA_DAMAGE = [
  "Gain #% of Damage as Extra Fire Damage",
  "Gain #% of Damage as Extra Cold Damage",
  "Gain #% of Damage as Extra Lightning Damage",
  "Gain #% of Damage as Extra Chaos Damage",
  "Gain #% of Damage as Extra Physical Damage",
];

const MARTIAL_WEAPON: ItemClassRules = {
  valued: new Set([
    "#% increased Physical Damage",
    "Adds # to # Physical Damage",
    "Adds # to # Fire Damage",
    "Adds # to # Cold Damage",
    "Adds # to # Lightning Damage",
    "#% increased Elemental Damage with Attacks",
    "#% increased Attack Speed",
    "#% increased Critical Hit Chance",
    "#% to Critical Hit Chance",
    "#% to Critical Damage Bonus",
    "# to Level of all Attack Skills",
    "# to Level of all Melee Skills",
    "# to Level of all Projectile Skills",
    "Bow Attacks fire # additional Arrows",
    "Loads an additional bolt",
    ...EXTRA_DAMAGE,
  ]),
  // several average damage affixes can add up, the price search compares DPS
  minStrongAffixes: 1,
  bone: "Jawbone",
  hasLordOmens: true,
};

const CASTER_WEAPON: ItemClassRules = {
  valued: new Set([
    "#% increased Spell Damage",
    "#% more Spell Damage",
    "#% more Spell Fire Damage",
    "#% more Spell Cold Damage",
    "#% more Spell Physical Damage",
    "#% increased Cast Speed",
    "#% increased Critical Hit Chance for Spells",
    "#% increased Critical Spell Damage Bonus",
    "# to Level of all Spell Skills",
    "# to Level of all Fire Spell Skills",
    "# to Level of all Cold Spell Skills",
    "# to Level of all Lightning Spell Skills",
    "# to Level of all Chaos Spell Skills",
    "# to Level of all Physical Spell Skills",
    ...EXTRA_DAMAGE,
  ]),
  bone: "Jawbone",
  hasLordOmens: true,
};

const SCEPTRE: ItemClassRules = {
  valued: new Set([
    "#% increased Spirit",
    "# to Spirit",
    "# to Level of all Minion Skills",
    "Allies in your Presence deal #% increased Damage",
    "Allies in your Presence have #% increased Attack Speed",
    "Allies in your Presence have #% increased Cast Speed",
    "Allies in your Presence have #% increased Critical Hit Chance",
    "Allies in your Presence have #% increased Critical Damage Bonus",
    "Minions have #% increased maximum Life",
  ]),
  bone: "Jawbone",
  hasLordOmens: true,
};

const ARMOUR_VALUED = [
  "# to maximum Life",
  "# to maximum Energy Shield",
  "# to Armour",
  "# to Evasion Rating",
  "#% increased Armour",
  "#% increased Evasion Rating",
  "#% increased Energy Shield",
  "#% increased Armour and Evasion",
  "#% increased Armour and Energy Shield",
  "#% increased Evasion and Energy Shield",
  ...RESISTANCES,
];

function armour(valued: string[] = [], required?: string): ItemClassRules {
  return {
    valued: new Set([...ARMOUR_VALUED, ...valued]),
    required,
    bone: "Rib",
  };
}

function jewellery(valued: string[]): ItemClassRules {
  return {
    valued: new Set([
      "# to maximum Life",
      "# to maximum Energy Shield",
      ...RESISTANCES,
      ...valued,
    ]),
    bone: "Collarbone",
    hasLordOmens: true,
  };
}

const SHIELD = armour([
  "#% to Maximum Fire Resistance",
  "#% to Maximum Cold Resistance",
  "#% to Maximum Lightning Resistance",
  "#% to all Maximum Elemental Resistances",
]);

const FOCUS: ItemClassRules = {
  ...armour([...CASTER_WEAPON.valued]),
};

/** Keys are `ItemCategory` values. */
export const ITEM_CLASSES: Readonly<Record<string, ItemClassRules>> = {
  "One Hand Mace": MARTIAL_WEAPON,
  "Two Hand Mace": MARTIAL_WEAPON,
  "One Hand Axe": MARTIAL_WEAPON,
  "Two Hand Axe": MARTIAL_WEAPON,
  "One Hand Sword": MARTIAL_WEAPON,
  "Two Hand Sword": MARTIAL_WEAPON,
  "Claw": MARTIAL_WEAPON,
  "Dagger": MARTIAL_WEAPON,
  "Spear": MARTIAL_WEAPON,
  "Flail": MARTIAL_WEAPON,
  "Warstaff": MARTIAL_WEAPON,
  "Talisman": MARTIAL_WEAPON,
  "Bow": MARTIAL_WEAPON,
  "Crossbow": MARTIAL_WEAPON,
  "Wand": CASTER_WEAPON,
  "Staff": CASTER_WEAPON,
  "Sceptre": SCEPTRE,
  "Helmet": armour([
    "#% increased Rarity of Items found",
    "#% increased Critical Hit Chance",
    "# to Level of all Minion Skills",
  ]),
  "Body Armour": armour(["# to Spirit"]),
  "Gloves": armour([
    "#% increased Attack Speed",
    "#% increased Critical Hit Chance",
    "#% increased Rarity of Items found",
    "# to Level of all Melee Skills",
    ...ATTACK_DAMAGE,
  ]),
  "Boots": armour(
    ["#% increased Movement Speed", "#% increased Rarity of Items found"],
    "#% increased Movement Speed",
  ),
  "Buckler": SHIELD,
  "Shield": SHIELD,
  "Targe": SHIELD,
  "CrestShield": SHIELD,
  "Focus": FOCUS,
  "Quiver": {
    valued: new Set([
      ...ATTACK_DAMAGE,
      "#% increased Damage with Bow Skills",
      "#% increased Attack Speed",
      "#% increased Critical Hit Chance",
      "#% increased Critical Damage Bonus",
      "# to Level of all Projectile Skills",
    ]),
    bone: "Jawbone",
  },
  "Ring": jewellery([
    ...ATTACK_DAMAGE,
    "#% increased Rarity of Items found",
    "#% increased Cast Speed",
    "#% increased Fire Damage",
    "#% increased Cold Damage",
    "#% increased Lightning Damage",
    "#% increased Chaos Damage",
  ]),
  "Amulet": jewellery([
    "#% increased maximum Life",
    "#% increased maximum Energy Shield",
    "# to Spirit",
    "# to all Attributes",
    "#% increased Rarity of Items found",
    "#% increased Spell Damage",
    "#% increased Cast Speed",
    "#% increased Critical Hit Chance",
    "#% increased Critical Damage Bonus",
    "# to Level of all Melee Skills",
    "# to Level of all Projectile Skills",
    "# to Level of all Spell Skills",
    "# to Level of all Minion Skills",
  ]),
  "Belt": jewellery([]),
};
