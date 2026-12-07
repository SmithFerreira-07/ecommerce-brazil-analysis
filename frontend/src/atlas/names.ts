import { humanizeSlug } from "../platform/format";

const CATEGORY_NAMES: Record<string, string> = {
  health_beauty: "Health & beauty",
  watches_gifts: "Watches & gifts",
  bed_bath_table: "Bed, bath & table",
  sports_leisure: "Sports & leisure",
  computers_accessories: "Computer accessories",
  furniture_decor: "Furniture & decor",
  housewares: "Housewares",
  cool_stuff: "Gadgets & novelties",
  auto: "Car parts",
  garden_tools: "Garden tools",
  toys: "Toys",
  baby: "Baby",
  perfumery: "Perfume",
  telephony: "Phones & accessories",
  office_furniture: "Office furniture",
  stationery: "Stationery",
  pet_shop: "Pet supplies",
  computers: "Computers",
  musical_instruments: "Musical instruments",
  uncategorized: "Uncategorized",
  electronics: "Electronics",
  small_appliances: "Small appliances",
  fashion_bags_accessories: "Bags & accessories",
  consoles_games: "Consoles & games",
  luggage_accessories: "Luggage",
  construction_tools_construction: "Building materials",
  home_appliances_2: "Home appliances (large)",
  home_construction: "Home improvement",
  home_appliances: "Home appliances",
  furniture_living_room: "Living-room furniture",
  agro_industry_and_commerce: "Agriculture & industry",
  home_confort: "Home comfort",
  fixed_telephony: "Landline phones",
  air_conditioning: "Air conditioning",
  kitchen_dining_laundry_garden_furniture: "Kitchen, laundry & garden furniture",
  audio: "Audio",
  books_general_interest: "Books, general interest",
  small_appliances_home_oven_and_coffee: "Ovens & coffee makers",
  construction_tools_lights: "Lighting",
  industry_commerce_and_business: "Business & industry supplies",
  construction_tools_safety: "Safety equipment",
  food: "Food",
  market_place: "Marketplace",
  costruction_tools_garden: "Garden building tools",
  fashion_shoes: "Shoes",
  art: "Art",
  drinks: "Drinks",
  signaling_and_security: "Signage & security",
  furniture_bedroom: "Bedroom furniture",
  books_technical: "Technical books",
  food_drink: "Food & drink",
  costruction_tools_tools: "Hand tools",
  fashion_male_clothing: "Men's clothing",
  christmas_supplies: "Christmas supplies",
  fashion_underwear_beach: "Underwear & swimwear",
  tablets_printing_image: "Tablets & printers",
  cine_photo: "Film & photo",
  dvds_blu_ray: "DVDs & Blu-ray",
  music: "Music",
  furniture_mattress_and_upholstery: "Mattresses & upholstery",
  books_imported: "Imported books",
  party_supplies: "Party supplies",
  portateis_cozinha_e_preparadores_de_alimentos: "Kitchen appliances",
  fashio_female_clothing: "Women's clothing",
  fashion_sport: "Sportswear",
  la_cuisine: "Cookware",
  arts_and_craftmanship: "Arts & crafts",
  diapers_and_hygiene: "Diapers & hygiene",
  pc_gamer: "Gaming PCs",
  flowers: "Flowers",
  home_comfort_2: "Home comfort (bedding)",
  cds_dvds_musicals: "CDs & musical DVDs",
  fashion_childrens_clothes: "Children's clothing",
  security_and_services: "Security services",
};

export function categoryName(slug: string): string {
  return CATEGORY_NAMES[slug] ?? humanizeSlug(slug);
}

const ACCENTED: Record<string, string> = {
  sao: "São",
  belem: "Belém",
  brasilia: "Brasília",
  florianopolis: "Florianópolis",
  goiania: "Goiânia",
  jundiai: "Jundiaí",
  niteroi: "Niterói",
  ribeirao: "Ribeirão",
  jose: "José",
  andre: "André",
  petropolis: "Petrópolis",
  teresopolis: "Teresópolis",
  sumare: "Sumaré",
  ilicinea: "Ilicínea",
  barbara: "Bárbara",
  maceio: "Maceió",
  vitoria: "Vitória",
  uberlandia: "Uberlândia",
  maringa: "Maringá",
  macae: "Macaé",
  taubate: "Taubaté",
  jacarei: "Jacareí",
  "d´oeste": "d'Oeste",
  "d'oeste": "d'Oeste",
};

const PARTICLES = new Set(["de", "do", "da", "dos", "das", "e"]);

export function cityName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((word, i) => {
      const lower = word.toLowerCase();
      if (ACCENTED[lower]) return ACCENTED[lower];
      if (i > 0 && PARTICLES.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

export function categoryInSentence(slug: string): string {
  const name = categoryName(slug);
  return /^[A-Z][a-z]/.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name;
}
