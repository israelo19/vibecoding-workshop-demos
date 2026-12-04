// Marlow Bay — the people of the bay, as the story jobs dress them. (Appearance keys follow APPEARANCE_OPTIONS.)
export const CAST = {
  mama: {
    name: 'Mama Tide',
    appearance: { build: 'curvy', skin: '#7A4A2B', hairStyle: 'headwrap', hairColor: '#17120F', facialHair: 'none', top: 'shirt', topColor: '#F7C531', bottom: 'skirt', bottomColor: '#C9573A', shoes: 'sandals', shoeColor: '#6E4526', hat: 'none', hatColor: '#EF6F57', glasses: 'round', extra: 'earrings' },
  },
  dex: {
    name: 'Dex',
    appearance: { build: 'broad', skin: '#D9A074', hairStyle: 'fade', hairColor: '#17120F', facialHair: 'beard', top: 'vest', topColor: '#3B4048', bottom: 'cargo', bottomColor: '#0B5F74', shoes: 'boots', shoeColor: '#3B4048', hat: 'cap', hatColor: '#EF6F57', glasses: 'none', extra: 'none' },
  },
  ines: {
    name: 'Captain Ines',
    appearance: { build: 'tall', skin: '#C68A5C', hairStyle: 'bun', hairColor: '#8E8E93', facialHair: 'none', top: 'jacket', topColor: '#111C36', bottom: 'wide', bottomColor: '#F6EFE2', shoes: 'loafers', shoeColor: '#3B4048', hat: 'cap', hatColor: '#F6EFE2', glasses: 'shades', extra: 'scarf' },
  },
  okoro: {
    name: 'Mr. Okoro',
    appearance: { build: 'stocky', skin: '#5E3A22', hairStyle: 'crop', hairColor: '#8E8E93', facialHair: 'moustache', top: 'shirt', topColor: '#F6EFE2', bottom: 'jeans', bottomColor: '#111C36', shoes: 'loafers', shoeColor: '#6E4526', hat: 'fedora', hatColor: '#F7C531', glasses: 'square', extra: 'none' },
  },
  lola: {
    name: 'Lola Reyes',
    appearance: { build: 'slim', skin: '#E8B88F', hairStyle: 'ponytail', hairColor: '#B6452C', facialHair: 'none', top: 'crop', topColor: '#EF6F57', bottom: 'joggers', bottomColor: '#111C36', shoes: 'hightops', shoeColor: '#F7C531', hat: 'none', hatColor: '#EF6F57', glasses: 'shades', extra: 'headphones' },
  },
  bram: {
    name: 'Sergeant Bram',
    appearance: { build: 'broad', skin: '#F3CBA5', hairStyle: 'crop', hairColor: '#A2673A', facialHair: 'moustache', top: 'shirt', topColor: '#2757C9', bottom: 'cargo', bottomColor: '#111C36', shoes: 'boots', shoeColor: '#111C36', hat: 'cap', hatColor: '#3B4048', glasses: 'none', extra: 'none' },
  },
  sal: {
    name: 'Old Sal',
    appearance: { build: 'stocky', skin: '#B07447', hairStyle: 'bald', hairColor: '#EDE7DC', facialHair: 'beard', top: 'tank', topColor: '#0B5F74', bottom: 'shorts', bottomColor: '#EAD9A8', shoes: 'sandals', shoeColor: '#6E4526', hat: 'bucket', hatColor: '#EAD9A8', glasses: 'none', extra: 'none' },
  },
  gary: {
    name: 'Gary',
    appearance: { build: 'average', skin: '#FBE0C8', hairStyle: 'quiff', hairColor: '#C99B5B', facialHair: 'goatee', top: 'hoodie', topColor: '#6B3E75', bottom: 'shorts', bottomColor: '#3B4048', shoes: 'sneakers', shoeColor: '#F6EFE2', hat: 'none', hatColor: '#EF6F57', glasses: 'wrap', extra: 'chain' },
  },
  vanDriver: {
    name: 'Van driver',
    appearance: { build: 'slim', skin: '#96603A', hairStyle: 'locs', hairColor: '#2E1D14', facialHair: 'stubble', top: 'tee', topColor: '#19A7A8', bottom: 'cargo', bottomColor: '#EAD9A8', shoes: 'boots', shoeColor: '#6E4526', hat: 'beanie', hatColor: '#E3A53A', glasses: 'none', extra: 'none' },
  },
};

/** build a character group for the driver's seat of a scripted car */
export function castDriver(game, who) {
  const c = CAST[who] || { name: who, appearance: null };
  try {
    const app = { ...game.M.defaultAppearance(), ...(c.appearance || game.M.randomAppearance()) };
    return { group: game.M.buildCharacter(app), name: c.name, appearance: app, scripted: true };
  } catch (err) { return { name: c.name, scripted: true }; }
}
