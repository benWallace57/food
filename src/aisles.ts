/** Draft Morrisons-style aisle order. Reorder in the app on the first shop; item aisles are remembered. */
export const DEFAULT_AISLES = [
  'Fruit & veg',
  'Bakery',
  'Meat & poultry',
  'Fish',
  'Dairy, eggs & cheese',
  'Chilled & deli',
  'Frozen',
  'Pasta, rice & noodles',
  'Tins & jars',
  'Sauces, oils & spices',
  'Baking & cereals',
  'Snacks & biscuits',
  'Drinks',
  'Household & toiletries',
  'Other',
]

// First matching rule wins, so specific things come before general ones.
const RULES: [string, RegExp][] = [
  ['Household & toiletries', /vaseline|toilet|washing|bin bag|foil|cling|kitchen roll|soap|shampoo|toothpaste|nappies|aloe/],
  ['Fruit & veg', /butternut|squash|green beans?|(lemon|lime) juice|juice of|zest|zucchini|pak choi|asian greens|garlic clove|chutney/],
  ['Sauces, oils & spices', /stock|broth|bouillon|gravy|black pepper|white pepper|ground pepper|peppercorn|^(sea |flaky |kosher |table )*salt\b|salt (and|&)|seasoning|worcester|sauce|paste|puree|purée|curry kit|blue dragon|fajita seasoning|\boil\b|vinegar|honey|syrup|mayo|ketchup|mustard|pesto|spice|cumin|paprika|cinnamon|cayenne|turmeric|oregano|marjoram|mixed herb|chilli powder|garlic powder|garam masala|nutmeg|bay leaf|bay leaves|chilli flakes|five-spice|ras-el|dried (herb|thyme|basil|mixed|chilli)|ground (cumin|coriander|cinnamon|ginger|nutmeg|turmeric)|sesame|tahini/],
  ['Baking & cereals', /chocolate|cocoa|custard powder|flour|sugar|baking|raisin|sultana|cereal|oats|porridge|breadcrumb|bran\b|marshmallow|icing|vanilla|yeast|apricot|cranberr|dried fruit|mixed fruit|almond|food colouring|honeycomb/],
  ['Meat & poultry', /chicken|mince|beef|pork|sausage|bacon|gammon|lamb|ham\b|chorizo|steak|meatball|burger|turkey|kiev|duck/],
  ['Fish', /salmon|tuna|haddock|cod\b|prawn|fish|mackerel|trout|seabass|sea bass/],
  ['Dairy, eggs & cheese', /milk|butter|cheese|cheddar|mozzarella|parmesan|yogh?urt|cream|crème|creme|egg|halloumi|feta|custard|margarine|ghee/],
  ['Chilled & deli', /hummus|houmous|fresh pasta|tortellini|dips?\b|coleslaw|slaw|guacamole|tofu/],
  ['Bakery', /bread|bun\b|buns\b|roll\b|rolls\b|wrap|tortilla|naan|flatbread|pitta|pita|baguette|french stick|crumpet|bagel|muffin|pain au|croissant/],
  ['Frozen', /frozen|ice cream|peas\b|fish fingers/],
  ['Pasta, rice & noodles', /pasta|penne|spaghetti|fusilli|rigatoni|tagliatelle|macaroni|shells|orzo|rice\b|noodle|udon|cous ?cous|gnocchi|lasagne|lentil|quinoa|bulgur|grains/],
  ['Tins & jars', /chopped tomato|plum tomato|passata|kidney bean|butter bean|cannellini|haricot|baked bean|chickpea|beans\b|pulses|sweetcorn|coconut milk|jar\b|tinned|canned|caper|cornichon|olives/],
  ['Snacks & biscuits', /crisps?|biscuit|cracker|nuts?\b|popcorn|tortilla chips/],
  ['Drinks', /\btea\b|coffee|juice|wine|beer|cider|squash|water\b|fizz/],
  ['Fruit & veg', /onion|shallot|garlic|pepper|tomato|potato|carrot|courgette|aubergine|broccoli|cauliflower|spinach|leek|mushroom|cucumber|lettuce|lettuce|salad|avocado|lemon|lime|apple|banana|orange|coriander|parsley|basil|mint|thyme|rosemary|ginger|chilli|chillies|spring onion|pumpkin|celery|cabbage|kale|mangetout|baby corn|corn on|rhubarb|mango|pineapple|berries|raspberr|strawberr|grapes|pear|veg|sprouts|swede|parsnip|beetroot|radish|rocket|chives|dill|sage|greens|sweet potato/],
]

const COUNT_TIN = /^(tin|tins|can|cans)$/

/** Best guess at which aisle an ingredient lives in. */
export function guessAisle(name: string, unit = ''): string {
  const n = name.toLowerCase()
  if (COUNT_TIN.test(unit)) return 'Tins & jars'
  for (const [aisle, re] of RULES) if (re.test(n)) return aisle
  return 'Other'
}

const STAPLE = new RegExp(
  [
    '^((freshly )?ground |black |white )*pepper( to taste)?$',
    'black pepper|salt (and|&) ',
    '^(sea |flaky sea |flaky |kosher |table )*salt\\b',
    '^((extra[- ]virgin|cold-pressed) )?(olive |vegetable |sunflower |rapeseed |cooking )?oil\\b',
    'stock (cube|pot)s?|bouillon|^stock$',
    '\\b(cumin|paprika|cinnamon|cayenne|turmeric|oregano|marjoram|garam masala|nutmeg|bay leaf|bay leaves|chilli powder|five-spice)\\b',
    'ground (coriander|ginger)',
    '^dried (herbs|thyme|basil|mixed herbs|chilli flakes)',
  ].join('|'),
)

/** Things that are normally already in the cupboard (oil, salt, pepper, dried herbs and spices, stock cubes). */
export const isDefaultStaple = (name: string) => STAPLE.test(name.toLowerCase().trim())
