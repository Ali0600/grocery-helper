// AI-authored recipes — generated OFFLINE by Claude Code from the current grocery.db
// deals + the always-have staples, then bundled into the app and shipped via OTA. There is
// NO runtime LLM/API call: the Recipes screen renders this file and matches each ingredient
// to the user's loaded offers client-side (see ../recipes.ts). Regenerate weekly when the
// flyers refresh (see docs/recipes.md). Each ingredient's `keywords` are German name stems
// matched as substrings of offer names (same signal as the Basket); `staple: true` marks a
// pantry item assumed on hand. Quantities are written for `servings`; the app scales them.
//
// Each recipe is authored for ONE chain, or for exactly TWO (the "Shop at" scope) — every
// non-staple ingredient comes from that chain's own candidate list. A recipe carries no store
// field on purpose: the app re-derives the stores from the live match each session, so a tag
// written here would be a claim about one week's flyer that quietly goes stale.
//
// Watch the STAPLE keywords: they are matched as substrings like any other, so bare 'salz'
// hits salted peanuts, 'pfeffer' hits Pfeffer-Salami, 'butter' hits a Buttercroissant and
// 'honig' hits a Walnuss-Honig-Brot. A false staple match is not cosmetic — it inflates the
// on-sale count the ranking uses. Seasoning is never worth pricing at all, so it is
// deliberately narrowed to standalone products and reads as "have".

import { RecipesData, RecipeIngredient } from '../types';

// Shared staple lines — identical in every recipe, so they are written once.
const onion = (qty: string, label = 'Onion'): RecipeIngredient => ({
  label,
  keywords: ['zwiebel'],
  qty,
  staple: true,
  exclude: ['lauchzwiebel', 'blumenzwiebel', 'zwiebelmettwurst', 'röstzwiebel', 'baguette', 'ciabatta', 'zwiebelbrot', 'schinkenzwiebelmett', 'zwiebelbällchen', 'schmalz', 'balsamico'],
});
const garlic = (qty: string): RecipeIngredient => ({
  label: 'Garlic',
  keywords: ['knoblauch'],
  qty,
  staple: true,
  exclude: ['wurst', 'salami', 'baguette', 'butter', 'creme', 'sauce', 'garnelen', 'pizzabrot', 'naan', 'papa joe'],
});
const oil = (qty: string, label = 'Oil'): RecipeIngredient => ({
  label,
  keywords: ['olivenöl', 'speiseöl', 'rapsöl', 'sonnenblumenöl'],
  qty,
  staple: true,
  exclude: ['grissini', 'antipasti', 'tischset', 'kürbiscreme', 'thunfisch'],
});
const butter = (qty: string): RecipeIngredient => ({
  label: 'Butter',
  keywords: ['butter'],
  qty,
  staple: true,
  exclude: ['buttermilch', 'erdnussbutter', 'peanut butter', 'butterkäse', 'butterkeks', 'knoblauchbutter', 'kräuterbutter', 'butterfly', 'fassbutter', 'brotaufstrich', 'croissant', 'baguette', 'kuchen', 'rama', 'butterschmalz', 'plätzchen', 'blätterteig', 'butter chicken', 'zopf', 'gebäck', 'laugenecke'],
});
const flour = (qty: string): RecipeIngredient => ({
  label: 'Flour',
  keywords: ['weizenmehl', 'dinkelmehl', 'mehl'],
  qty,
  staple: true,
  exclude: ['mehlschwitze', 'semmelmehl', 'eierkuchenmehl', 'eierkuchen-mehl', 'paniermehl', 'mehrkorn'],
});
const milk = (qty: string): RecipeIngredient => ({
  label: 'Milk',
  keywords: ['haltbare milch', 'frische milch', 'vollmilch', 'landmilch', 'weidemilch', 'frischmilch'],
  qty,
  staple: true,
  exclude: ['milchreis', 'milchschnitte', 'kokosnussmilch', 'buttermilch', 'kondensmilch', 'kaffee-milch', 'müllermilch', 'schoko', 'baumkuchen', 'tannenbäume', 'sternschnuppen'],
});
const sugar = (qty: string): RecipeIngredient => ({
  label: 'Sugar',
  keywords: ['zucker'],
  qty,
  staple: true,
  exclude: ['zuckermais', 'zuckermelone', 'puderzucker', 'zuckerwatte', 'zuckerzusatz', 'cola', 'zero', 'zuckerfrei', 'zuckerdekor', 'zuckerstangen', 'zuckerglasur', 'vanille', 'vanillin'],
});
const eggs = (qty: string): RecipeIngredient => ({
  label: 'Eggs',
  keywords: ['eier'],
  qty,
  staple: true,
  exclude: ['eierlikör', 'eiersalat', 'eierkuchen', 'eierkocher', 'eiernudeln', 'dessert-ei', 'puddingdessert', 'tagliatelle', 'spätzle', 'frischei-waffeln'],
});
const rice = (qty: string): RecipeIngredient => ({
  label: 'Rice',
  keywords: ['basmati', 'jasminreis', 'langkornreis', 'express-reis', 'expressreis'],
  qty,
  staple: true,
  exclude: ['milchreis', 'waffel', 'snack', 'drink'],
});
const pasta = (qty: string, label = 'Pasta'): RecipeIngredient => ({
  label,
  keywords: ['spaghetti', 'teigwaren', 'nudeln', 'pasta'],
  qty,
  staple: true,
  exclude: ['sauce', 'fix', 'pastasauce', 'carbonara', 'instantnudel', 'instant-nudel', 'nudel snack', 'alfredo', 'dampfnudeln', 'bolognese', 'eishörnchen', 'cup', 'terrine', 'magic asia', 'pesto', 'pasta pot', 'bowl', 'glasnudeln', 'bratnudeln', 'nudelsuppe', 'wok-nudeln', 'mie-nudeln', 'konjak', 'gebratene', 'spaghetteria', 'asia', 'gemüsepasta', 'christmas', 'weihnachts'],
});
const saltPepper: RecipeIngredient = { label: 'Salt & pepper', keywords: ['speisesalz', 'meersalz'], staple: true };
const salt: RecipeIngredient = { label: 'Salt', keywords: ['speisesalz', 'meersalz'], staple: true };

// 'marzipan': EDEKA's "Marzipan-kartoffeln" are sweets filed under vegetables;
// 'bratkartoffel': E center's ready-fried potatoes are not raw ones.
const POTATO_EXCLUDE = ['süßkartoffel', 'rösti', 'chips', 'salat', 'puffer', 'reibekuchen', 'marzipan', 'bratkartoffel', 'auflauf', 'brot', 'knödel', 'klöße', 'püree', 'mal anders', 'wedges', 'herzoginkartoffel'];
// 'schale': REWE's "Dr. Oetker Finesse Zitronenschale" is baking zest, not a lemon.
const LEMON = (qty: string): RecipeIngredient => ({ label: 'Lemon', keywords: ['zitronen'], qty, exclude: ['schale', 'saft', 'tee', 'limo', 'kuchen', 'aroma'] });
const ROMA_TOMATOES = (qty: string, label = 'Roma tomatoes'): RecipeIngredient => ({ label, keywords: ['romatomaten'], qty, exclude: ['getrocknet', 'sauce'] });
const MUSHROOMS = (qty: string): RecipeIngredient => ({ label: 'Mushrooms', keywords: ['champignons'], qty, exclude: ['creme', 'suppe', 'sauce', 'cambozola', 'pfanne'] });
const RED_PEPPER = (qty: string): RecipeIngredient => ({
  label: 'Red pepper',
  keywords: ['paprika, rot', 'paprika rot', 'paprika'],
  qty,
  exclude: ['gefüllt', 'chips', 'salami', 'wurst', 'gewürz', 'edelsüß', 'pulver', 'paprikarand', 'pastete', 'snack', 'smoked'],
});
const GRANA: RecipeIngredient = { label: 'Grana Padano', keywords: ['grana padano'], qty: '60 g' };
const PEANUT_BUTTER = (qty: string): RecipeIngredient => ({ label: 'Peanut butter', keywords: ['whole earth', 'erdnussbutter', 'erdnusscreme'], qty });
const AGAVE = (qty: string): RecipeIngredient => ({ label: 'Agave syrup', keywords: ['agavendicksaft', 'agavensirup'], qty });

export const RECIPES: RecipesData = {
  generatedFor: '10115',
  generatedAt: '2026-11-22',
  recipes: [
    // ---- single store: ALDI ----
    {
      id: 'aldi-lachs-senfbutter-rosenkohl',
      title: 'Salmon with Mustard Butter, Brussels Sprouts & Potatoes',
      summary: 'Pan-roasted salmon fillets with browned Brussels sprouts and boiled potatoes, all spooned over with a sharp mustard butter.',
      servings: 2,
      timeMinutes: 35,
      tags: ['pescatarian', 'german', 'dinner'],
      ingredients: [
        { label: 'Salmon fillets', keywords: ['lachsfilet'], qty: '2', exclude: ['vegan', 'schinken', 'blätterteig', 'räucher', 'trüffel', 'stremel'] },
        { label: 'Brussels sprouts', keywords: ['rosenkohl'], qty: '400 g', exclude: ['auflauf', 'rahm'] },
        { label: 'Potatoes', keywords: ['speisekartoffeln', 'kartoffeln'], qty: '500 g', exclude: POTATO_EXCLUDE },
        { label: 'Mustard', keywords: ['senf'], qty: '1 tbsp', exclude: ['sauce', 'gurke', 'dressing', 'hering', 'matjes', 'honig'] },
        butter('3 tbsp'),
        oil('2 tbsp'),
        saltPepper,
      ],
      steps: [
        'Boil the potatoes in salted water for about 20 minutes. Trim and halve the Brussels sprouts and blanch them for 3 minutes in the same pot.',
        'Fry the sprouts cut side down in 1 tbsp oil until deeply browned; push them aside, add the rest of the oil and cook the seasoned salmon 3–4 minutes a side.',
        'Melt the butter, whisk in the mustard and a pinch of salt, and spoon it over the salmon, sprouts and potatoes.',
      ],
    },
    {
      id: 'aldi-ruehrei-spinat-champignons-broetchen',
      title: 'Spinach & Mushroom Scrambled Eggs on Crusty Rolls',
      summary: 'Soft butter-scrambled eggs folded through wilted spinach and browned mushrooms, piled onto warm baguette rolls with a little grated cheese.',
      servings: 2,
      timeMinutes: 15,
      tags: ['vegetarian', 'french', 'breakfast'],
      ingredients: [
        { label: 'Baby spinach', keywords: ['spinat'], qty: '100 g', exclude: ['rahm', 'lasagne', 'pizza', 'tortelloni', 'blätterteig', 'ravioli', 'blubb'] },
        MUSHROOMS('150 g'),
        { label: 'Baguette rolls', keywords: ['baguettebrötchen', 'baguette brötchen'], qty: '2' },
        { label: 'Grated cheese', keywords: ['reibekäse'], qty: '30 g' },
        eggs('4'),
        butter('1 tbsp'),
        saltPepper,
      ],
      steps: [
        'Warm the rolls in the oven. Slice the mushrooms and fry them in half the butter until golden, then stir in the spinach just until it wilts.',
        'Beat the eggs with salt and pepper, add the rest of the butter to the pan and scramble the eggs gently over low heat with the vegetables.',
        'Split the rolls, spoon the eggs in and scatter over the grated cheese.',
      ],
    },

    // ---- single store: dm (clearance only — one cookable line each, so both lean on staples) ----
    {
      id: 'dm-kuerbiscreme-pasta-knoblauch',
      title: 'Pumpkin Cream Pasta with Crispy Garlic',
      summary: 'Pasta tossed in a jar of pumpkin-and-olive-oil cream loosened with its cooking water, topped with golden garlic chips and black pepper.',
      servings: 2,
      timeMinutes: 20,
      tags: ['vegan', 'italian', 'lunch'],
      ingredients: [
        { label: 'Pumpkin cream', keywords: ['kürbiscreme'], qty: '180 g' },
        pasta('250 g'),
        garlic('4 cloves'),
        onion('1'),
        oil('3 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Boil the pasta in well-salted water. Slice the garlic thinly and warm it in the oil from cold, lifting it out when pale gold.',
        'Soften the finely diced onion in the garlic oil for 5 minutes, then stir in the pumpkin cream.',
        'Toss in the drained pasta with a ladle of its cooking water until glossy, season with plenty of pepper and scatter over the garlic chips.',
      ],
    },
    {
      id: 'dm-kaiserschmarrn-fruechtetee-sirup',
      title: 'Kaiserschmarrn with Berry Tea Syrup',
      summary: 'A fluffy, torn Austrian pancake caramelised with sugar in the pan, served with a ruby cranberry-strawberry tea syrup.',
      servings: 3,
      timeMinutes: 30,
      tags: ['vegetarian', 'austrian', 'breakfast'],
      ingredients: [
        { label: 'Berry fruit tea', keywords: ['früchtetee'], qty: '3 tbsp loose' },
        flour('150 g'),
        milk('250 ml'),
        eggs('4'),
        sugar('6 tbsp'),
        butter('3 tbsp'),
        salt,
      ],
      steps: [
        'Steep the tea in 250 ml of boiling water for 10 minutes, strain it hard and boil it with 4 tbsp sugar until it turns syrupy.',
        'Whisk the flour, milk, egg yolks and a pinch of salt; beat the whites stiff with 1 tbsp sugar and fold them in.',
        'Pour into a hot buttered pan, cook until set underneath, flip in pieces and tear into chunks with two forks; sprinkle with the last sugar, let it caramelise, and serve with the syrup.',
      ],
    },

    // ---- single store: EDEKA ----
    {
      id: 'edeka-paprika-haehnchenkeulen-kartoffeln',
      title: 'Paprika Chicken Legs with Peppers & Potatoes',
      summary: 'Chicken legs rubbed with paprika and roasted on a tray of potatoes, red peppers and onions until the skin crackles, finished with fresh parsley.',
      servings: 3,
      timeMinutes: 60,
      tags: ['meat', 'hungarian', 'dinner'],
      ingredients: [
        { label: 'Chicken legs', keywords: ['hähnchenkeulen', 'hähnchenkeule'], qty: '3', exclude: ['paniert', 'nuggets', 'vegan'] },
        RED_PEPPER('2'),
        { label: 'Potatoes', keywords: ['speisekartoffeln', 'kartoffeln'], qty: '800 g', exclude: POTATO_EXCLUDE },
        { label: 'Flat-leaf parsley', keywords: ['petersilie'], qty: '1 bunch', exclude: ['kartoffeln', 'pesto'] },
        onion('2'),
        garlic('3 cloves'),
        oil('3 tbsp'),
        saltPepper,
      ],
      steps: [
        'Heat the oven to 210 °C. Cut the potatoes into wedges, the peppers into strips and the onions into eighths; toss with half the oil and salt on a deep tray.',
        'Rub the chicken legs with the rest of the oil, crushed garlic, salt, pepper and plenty of sweet paprika and sit them on top of the vegetables.',
        'Roast 45–50 minutes until the skin is crisp and the juices run clear, then scatter over the chopped parsley.',
      ],
    },
    {
      id: 'edeka-skyr-bowl-banane-himbeeren',
      title: 'Skyr Bowl with Banana & Raspberries',
      summary: 'Thick, tangy skyr topped with sliced banana, fresh raspberries and a scatter of plump sultanas.',
      servings: 2,
      timeMinutes: 5,
      tags: ['vegetarian', 'icelandic', 'breakfast'],
      ingredients: [
        { label: 'Plain skyr', keywords: ['skyr'], qty: '400 g', exclude: ['drink', 'vanille', 'protein', 'erdbeer', 'heidelbeer'] },
        { label: 'Bananas', keywords: ['bananen'], qty: '2', exclude: ['chips', 'kirsch', 'getränk', 'saft', 'milch'] },
        { label: 'Raspberries', keywords: ['himbeeren'], qty: '125 g', exclude: ['essig', 'tee', 'konfitüre', 'joghurt'] },
        { label: 'Sultanas', keywords: ['sultaninen'], qty: '2 tbsp' },
      ],
      steps: [
        'Spoon the skyr into two bowls.',
        'Slice the bananas over the top and scatter on the raspberries.',
        'Finish with the sultanas.',
      ],
    },

    // ---- single store: E center ----
    {
      id: 'edeka-center-garnelen-mie-nudeln-brokkoli',
      title: 'Prawn & Broccoli Mie Noodle Stir-Fry',
      summary: 'Juicy prawns flash-fried with broccoli, red pepper and lots of garlic, tossed through springy mie noodles.',
      servings: 2,
      timeMinutes: 20,
      tags: ['pescatarian', 'chinese', 'dinner'],
      ingredients: [
        { label: 'Prawns', keywords: ['garnelen'], qty: '200 g', exclude: ['marzipan', 'trüffel', 'knusper', 'ring', 'pfanne', 'cocktail', 'vegan'] },
        { label: 'Broccoli', keywords: ['brokkoli', 'broccoli'], qty: '1 head', exclude: ['stangenbrokkoli', 'bimi', 'auflauf', 'schinkensalat'] },
        { label: 'Mie noodles', keywords: ['mie-nudeln', 'mie nudeln', 'mienudeln'], qty: '250 g' },
        RED_PEPPER('1'),
        garlic('4 cloves'),
        onion('1'),
        oil('3 tbsp'),
        saltPepper,
      ],
      steps: [
        'Cook the noodles as the pack says and drain. Cut the broccoli into small florets and the pepper and onion into thin strips.',
        'Stir-fry the broccoli, pepper and onion in very hot oil for 4 minutes with a splash of water, then add the prawns and sliced garlic and fry 2–3 minutes until pink.',
        'Toss in the noodles, season well and serve straight from the pan.',
      ],
    },
    {
      id: 'edeka-center-avocado-tomate-mehrkornbrot',
      title: 'Avocado & Tomato Smash on Multigrain',
      summary: 'Lemony crushed avocado piled on toasted multigrain bread with juicy vine tomatoes and a crack of black pepper.',
      servings: 2,
      timeMinutes: 10,
      tags: ['vegan', 'mexican', 'lunch'],
      ingredients: [
        { label: 'Avocado', keywords: ['avocado'], qty: '2', exclude: ['creme', 'öl', 'dip'] },
        { label: 'Vine tomatoes', keywords: ['rispentomaten'], qty: '2', exclude: ['getrocknet', 'sauce'] },
        LEMON('½'),
        { label: 'Multigrain bread', keywords: ['mehrkornbrot', 'körnerbrot'], qty: '4 slices' },
        onion('¼', 'Red onion'),
        oil('1 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Toast the bread. Mash the avocado with the lemon juice, a pinch of salt and the very finely chopped onion.',
        'Slice the tomatoes.',
        'Spread the avocado on the toast, top with the tomatoes, drizzle with the oil and grind over pepper.',
      ],
    },

    // ---- single store: Lidl ----
    {
      id: 'lidl-schweinefilet-champignons-spitzkohl',
      title: 'Pork Tenderloin with Creamy Mushrooms & Pointed Cabbage',
      summary: 'Seared pork tenderloin medallions in a creamy mushroom sauce, with buttery sautéed pointed cabbage on the side.',
      servings: 3,
      timeMinutes: 30,
      tags: ['meat', 'german', 'dinner'],
      ingredients: [
        { label: 'Pork tenderloin', keywords: ['schweinefilet'], qty: '500 g', exclude: ['aufschnitt', 'medaillons im speckmantel'] },
        MUSHROOMS('250 g'),
        { label: 'Pointed cabbage', keywords: ['spitzkohl'], qty: '½ head', exclude: ['salat'] },
        { label: 'Cooking cream', keywords: ['culinesse', 'kochsahne', 'cremefine'], qty: '200 ml' },
        onion('1'),
        butter('2 tbsp'),
        oil('1 tbsp'),
        saltPepper,
      ],
      steps: [
        'Cut the pork into 3 cm medallions, season and sear in the oil for 3 minutes a side; set aside.',
        'Fry the sliced mushrooms and onion in the same pan until golden, pour in the cream, simmer 3 minutes and return the pork to warm through.',
        'Meanwhile shred the cabbage and sauté it in the butter with a splash of water for 6 minutes; season and serve with the pork.',
      ],
    },
    {
      id: 'lidl-griechischer-salat-hirtenkaese',
      title: 'Greek Salad with Shepherd’s Cheese',
      summary: 'Chunky Roma tomatoes and cucumber with red onion and a slab of crumbly white shepherd’s cheese, dressed in lemon and olive oil.',
      servings: 2,
      timeMinutes: 10,
      tags: ['vegetarian', 'greek', 'lunch'],
      ingredients: [
        ROMA_TOMATOES('4'),
        { label: 'Cucumber', keywords: ['salatgurke', 'gurken'], qty: '1', exclude: ['gewürz', 'kühne', 'spreelinge', 'eingelegt', 'essig', 'gurkensalat'] },
        { label: 'Shepherd’s cheese', keywords: ['hirtenkäse', 'schafskäse'], qty: '200 g', exclude: ['creme', 'paprika'] },
        LEMON('½'),
        onion('1', 'Red onion'),
        oil('4 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Cut the tomatoes and cucumber into chunks and slice the onion into thin rings.',
        'Whisk the oil with the lemon juice, salt and pepper and toss it with the vegetables.',
        'Lay the cheese on top in one piece (or broken into big chunks) and grind over pepper.',
      ],
    },

    // ---- single store: Penny ----
    {
      id: 'penny-haehnchengyros-krautsalat-reis',
      title: 'Chicken Gyros Bowl with Quick Cabbage Slaw',
      summary: 'Crisp-fried chicken gyros over rice with a sharp shredded white-cabbage slaw, Roma tomatoes and crunchy romaine.',
      servings: 3,
      timeMinutes: 25,
      tags: ['meat', 'greek', 'dinner'],
      ingredients: [
        { label: 'Chicken gyros', keywords: ['hähnchengyros', 'hähnchen-gyros'], qty: '400 g', exclude: ['vegan', 'veggie'] },
        { label: 'White cabbage', keywords: ['weißkohl', 'weisskohl'], qty: '¼ head', exclude: ['salat', 'eintopf'] },
        ROMA_TOMATOES('3'),
        { label: 'Romaine hearts', keywords: ['salatherzen', 'romana'], qty: '1' },
        rice('200 g'),
        onion('1'),
        oil('3 tbsp'),
        saltPepper,
      ],
      steps: [
        'Cook the rice. Shred the cabbage very finely, massage it with a pinch of salt and 1 tbsp oil and leave it to soften.',
        'Fry the gyros with the sliced onion in the rest of the oil over high heat for 8–10 minutes until crisp at the edges.',
        'Fill bowls with rice, the gyros, the slaw, chopped tomatoes and shredded romaine.',
      ],
    },
    {
      id: 'penny-gnocchi-champignons-grana',
      title: 'Pan-Fried Gnocchi with Mushrooms & Grana Padano',
      summary: 'Gnocchi fried golden in butter with brown mushrooms and garlic, showered with grated Grana Padano.',
      servings: 2,
      timeMinutes: 20,
      tags: ['vegetarian', 'italian', 'lunch'],
      ingredients: [
        { label: 'Gnocchi', keywords: ['gnocchi'], qty: '400 g', exclude: ['auflauf', 'pfanne'] },
        MUSHROOMS('250 g'),
        GRANA,
        garlic('2 cloves'),
        butter('2 tbsp'),
        oil('1 tbsp'),
        saltPepper,
      ],
      steps: [
        'Fry the gnocchi straight from the pack in the oil and half the butter for 6–8 minutes, turning, until golden; tip out.',
        'Fry the sliced mushrooms in the rest of the butter until browned, add the sliced garlic for the last minute.',
        'Return the gnocchi, season well and serve with plenty of grated cheese.',
      ],
    },

    // ---- single store: REWE ----
    {
      id: 'rewe-lachs-pakchoi-reis',
      title: 'Lemon-Garlic Salmon with Pak Choi & Rice',
      summary: 'Crisp-skinned salmon fillet over fluffy rice with garlicky pan-wilted pak choi and a squeeze of lemon.',
      servings: 2,
      timeMinutes: 25,
      tags: ['pescatarian', 'asian', 'dinner'],
      ingredients: [
        { label: 'Salmon fillet', keywords: ['lachs-filet', 'lachsfilet'], qty: '300 g', exclude: ['vegan', 'schinken', 'blätterteig', 'räucher', 'trüffel', 'stremel'] },
        { label: 'Pak choi', keywords: ['pakchoi', 'pak choi', 'pak-choi'], qty: '2 heads' },
        LEMON('1'),
        rice('160 g'),
        garlic('3 cloves'),
        oil('2 tbsp'),
        saltPepper,
      ],
      steps: [
        'Cook the rice. Halve the pak choi lengthways.',
        'Season the salmon and fry it skin side down in the oil for 5 minutes, flip and cook 2 more; squeeze over half the lemon.',
        'In the same pan, fry the sliced garlic for 30 seconds, add the pak choi and a splash of water and cover for 2 minutes; serve with the rice, salmon and lemon wedges.',
      ],
    },
    {
      id: 'rewe-pasta-kirschtomaten-rucola-zitrone',
      title: 'Spaghetti with Cherry Tomatoes, Rocket & Lemon',
      summary: 'Sweet cherry tomatoes blistered in garlic oil and tossed through spaghetti with peppery rocket and lemon zest.',
      servings: 2,
      timeMinutes: 20,
      tags: ['vegan', 'italian', 'lunch'],
      ingredients: [
        ROMA_TOMATOES('250 g', 'Cherry tomatoes'),
        { label: 'Rocket', keywords: ['rucola'], qty: '80 g', exclude: ['pesto', 'salami', 'pizza'] },
        LEMON('1'),
        pasta('250 g', 'Spaghetti'),
        garlic('3 cloves'),
        oil('4 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Boil the pasta in well-salted water.',
        'Fry the halved tomatoes and sliced garlic in the oil over high heat until they start to burst; grate in the lemon zest.',
        'Toss in the drained pasta with a splash of cooking water, the lemon juice and the rocket, and season well.',
      ],
    },

    // ---- single store: Rossmann (pantry shelf only — both lean on staples) ----
    {
      id: 'rossmann-erdnuss-nudeln',
      title: 'Garlicky Peanut Noodles',
      summary: 'Noodles coated in a silky peanut-butter sauce sweetened with agave and sharpened with garlic and black pepper.',
      servings: 2,
      timeMinutes: 15,
      tags: ['vegan', 'asian', 'dinner'],
      ingredients: [
        PEANUT_BUTTER('4 tbsp'),
        AGAVE('1 tbsp'),
        pasta('250 g', 'Spaghetti or noodles'),
        garlic('2 cloves'),
        onion('1'),
        oil('1 tbsp'),
        saltPepper,
      ],
      steps: [
        'Boil the pasta; save a mug of the cooking water before draining.',
        'Soften the finely chopped onion and garlic in the oil, then take off the heat and whisk in the peanut butter, agave and enough cooking water to make a pourable sauce.',
        'Toss the noodles through the sauce, season with salt and lots of pepper, and serve warm or cold.',
      ],
    },
    {
      id: 'rossmann-pfannkuchen-erdnuss-agave',
      title: 'Fluffy Pancakes with Peanut Butter & Agave',
      summary: 'A stack of thick American-style pancakes, spread with warm peanut butter and drizzled with agave syrup.',
      servings: 2,
      timeMinutes: 20,
      tags: ['vegetarian', 'american', 'breakfast'],
      ingredients: [
        PEANUT_BUTTER('3 tbsp'),
        AGAVE('3 tbsp'),
        flour('150 g'),
        milk('200 ml'),
        eggs('2'),
        sugar('1 tbsp'),
        butter('2 tbsp'),
        salt,
      ],
      steps: [
        'Whisk the flour, sugar and a pinch of salt with the milk, eggs and 1 tbsp melted butter into a thick batter.',
        'Cook ladlefuls in a lightly buttered pan over medium heat until bubbles appear, then flip and cook 1 more minute.',
        'Stack the pancakes, spread the top with peanut butter so it melts in, and pour over the agave.',
      ],
    },

    // ---- two stores ----
    {
      id: 'edeka-rewe-rinderrouladen-rotkohl',
      title: 'Beef Rouladen with Red Cabbage & Potatoes',
      summary: 'Classic beef rolls filled with soup greens and onion, slowly braised in their gravy, with sweet-sour red cabbage and boiled potatoes.',
      servings: 4,
      timeMinutes: 120,
      tags: ['meat', 'german', 'dinner'],
      ingredients: [
        { label: 'Beef rouladen', keywords: ['rinder-rouladen', 'rinderrouladen', 'rinderroulade'], qty: '4' },
        { label: 'Soup greens', keywords: ['suppengrün', 'suppengemüse'], qty: '1 bunch' },
        { label: 'Red cabbage', keywords: ['rotkohl'], qty: '1 jar', exclude: ['salat'] },
        { label: 'Potatoes', keywords: ['speisekartoffeln', 'kartoffeln'], qty: '800 g', exclude: POTATO_EXCLUDE },
        onion('2', 'Onions'),
        flour('1 tbsp'),
        oil('2 tbsp'),
        saltPepper,
      ],
      steps: [
        'Cut the carrot, celeriac and leek from the soup greens into thin strips. Season the rouladen, lay strips of vegetables and onion on each, roll up tightly and secure with toothpicks.',
        'Brown them all over in the oil, add the rest of the chopped vegetables and 500 ml water, cover and braise gently for 90 minutes; thicken the gravy with the flour stirred into a little cold water.',
        'For the last 25 minutes boil the potatoes and gently heat the red cabbage, and serve both with the rouladen and gravy.',
      ],
    },
    {
      id: 'aldi-penny-putenbaellchen-tomate-grana',
      title: 'Turkey Meatballs in Tomato Sauce with Grana Padano',
      summary: 'Light turkey meatballs simmered in a garlicky passata sauce, served over pasta with plenty of grated Grana Padano.',
      servings: 3,
      timeMinutes: 35,
      tags: ['meat', 'italian', 'dinner'],
      ingredients: [
        { label: 'Minced turkey', keywords: ['putenhackfleisch', 'puten-hackfleisch', 'putenhack'], qty: '400 g' },
        { label: 'Passata', keywords: ['passata'], qty: '700 g' },
        GRANA,
        pasta('300 g'),
        eggs('1'),
        onion('1'),
        garlic('3 cloves'),
        oil('2 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Mix the turkey with the egg, half the grated cheese, salt and pepper and roll into walnut-sized balls.',
        'Brown the meatballs in the oil, add the chopped onion and garlic for 2 minutes, pour in the passata and simmer gently for 15 minutes.',
        'Cook the pasta, toss with the sauce and meatballs and serve with the rest of the cheese.',
      ],
    },
    {
      id: 'lidl-edeka-center-dorade-zucchini-paprika',
      title: 'Sea Bream with Lemon, Zucchini & Peppers',
      summary: 'Crisp-skinned sea bream fillets on a pan of softened zucchini, red pepper and vine tomatoes, finished with lemon and olive oil.',
      servings: 2,
      timeMinutes: 25,
      tags: ['pescatarian', 'mediterranean', 'lunch'],
      ingredients: [
        { label: 'Sea bream fillets', keywords: ['doradenfilet', 'dorade'], qty: '2' },
        { label: 'Zucchini', keywords: ['zucchini'], qty: '1', exclude: ['puffer', 'nudeln', 'spaghetti', 'saaten'] },
        RED_PEPPER('1'),
        { label: 'Vine tomatoes', keywords: ['rispentomaten'], qty: '2', exclude: ['getrocknet', 'sauce'] },
        LEMON('1'),
        garlic('2 cloves'),
        oil('3 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Slice the zucchini and pepper and chop the tomatoes; soften them in 2 tbsp oil with the garlic for 10 minutes and season.',
        'Score the fish skin, season, and fry skin side down in the rest of the oil for 3–4 minutes until crisp, then 1 minute on the flesh side.',
        'Serve the fish on the vegetables with lemon squeezed over.',
      ],
    },
    {
      id: 'rewe-penny-huettenkaese-roggenbroetchen',
      title: 'Cottage Cheese & Tomato Rye Rolls',
      summary: 'Toasted rye rolls heaped with creamy cottage cheese, sweet cherry tomatoes and a handful of rocket.',
      servings: 2,
      timeMinutes: 10,
      tags: ['vegetarian', 'german', 'breakfast'],
      ingredients: [
        { label: 'Rye rolls', keywords: ['roggen-brötchen', 'roggenbrötchen'], qty: '4' },
        { label: 'Cottage cheese', keywords: ['hüttenkäse', 'körniger frischkäse'], qty: '200 g' },
        ROMA_TOMATOES('150 g', 'Cherry tomatoes'),
        { label: 'Rocket', keywords: ['rucola'], qty: '1 handful', exclude: ['pesto', 'salami', 'pizza'] },
        oil('1 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Bake or toast the rolls and split them.',
        'Spoon on the cottage cheese and top with the halved tomatoes and rocket.',
        'Drizzle with a little oil and season with salt and plenty of pepper.',
      ],
    },
    {
      id: 'aldi-edeka-kartoffelsuppe-petersilie',
      title: 'Creamy Potato & Soup-Vegetable Soup with Parsley',
      summary: 'A thick, homely potato soup built on carrot, celeriac and leek, partly blended until creamy and finished with a mound of fresh parsley.',
      servings: 4,
      timeMinutes: 40,
      tags: ['vegan', 'german', 'lunch'],
      ingredients: [
        { label: 'Potatoes', keywords: ['speisekartoffeln', 'kartoffeln'], qty: '800 g', exclude: POTATO_EXCLUDE },
        { label: 'Soup vegetables', keywords: ['suppengemüse', 'suppengrün'], qty: '1 pack' },
        { label: 'Flat-leaf parsley', keywords: ['petersilie'], qty: '1 bunch', exclude: ['kartoffeln', 'pesto'] },
        onion('2'),
        oil('2 tbsp'),
        saltPepper,
      ],
      steps: [
        'Dice the onions, potatoes and soup vegetables and soften the onion and vegetables in the oil for 5 minutes.',
        'Add the potatoes and 1.2 l water with a good pinch of salt and simmer 25 minutes until everything is soft.',
        'Blend about half the soup and stir it back in, season well and serve with the chopped parsley on top.',
      ],
    },
  ],
};
