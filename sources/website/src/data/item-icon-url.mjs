export const itemIconDataPath = '/data/item-icons.json';

export const itemIconLibraryIds = new Set([
  'items', 'item-changes', 'commerce', 'auction', 'bis', 'pvp',
  'reputation-rewards', 'raid-consumables', 'undermine-real',
]);

const alternateIconPaths = {
  237233: 'us/icons/56/inv_jewelcrafting_goldenowl',
  939375: 'us/icons/56/wow_store',
  1508495: 'us/icons/56/inv_misc_claw_lobstrok_purple',
  2576092: 'us/icons/56/spell_necro_dischargenecroticcore',
  4554333: 'us/icons/36/4554333',
  5948193: 'forever-us/icons/56/5948193',
  7583591: 'forever-us/icons/56/7583591',
  7583601: 'forever-us/icons/56/7583601',
  7672597: 'forever-us/icons/56/7672597',
  7672672: 'forever-us/icons/56/7672672',
  7699045: 'forever-us/icons/56/7699045',
  7699056: 'forever-us/icons/56/7699056',
  7699250: 'forever-us/icons/56/7699250',
  7699438: 'forever-us/icons/56/7699438',
  7699561: 'forever-us/icons/56/7699561',
  7672673: 'forever-us/icons/56/7672673',
  7737711: 'us/icons/36/7737711',
  7826351: 'tw/icons/56/7826351',
  7941423: 'forever-us/icons/56/7941423',
  8382581: 'forever-us/icons/56/8382581',
  8382585: 'forever-us/icons/56/8382585',
};

export function itemIconUrl(fileId) {
  if (!Number.isSafeInteger(fileId) || fileId <= 0) return undefined;
  const iconPath = alternateIconPaths[fileId] ?? 'us/icons/56/' + fileId;
  return 'https://render.worldofwarcraft.com/' + iconPath + '.jpg';
}
