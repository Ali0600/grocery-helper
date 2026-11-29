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
  exclude: ['eierlikör', 'eiersalat', 'eierkuchen', 'eierkocher', 'eiernudeln', 'dessert-ei', 'puddingdessert', 'tagliatelle', 'spätzle', 'frischei-waffeln', 'eierteigware'],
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
  exclude: ['sauce', 'fix', 'pastasauce', 'carbonara', 'instantnudel', 'instant-nudel', 'nudel snack', 'alfredo', 'dampfnudeln', 'bolognese', 'eishörnchen', 'cup', 'terrine', 'magic asia', 'pesto', 'pasta pot', 'bowl', 'glasnudeln', 'bratnudeln', 'nudelsuppe', 'wok-nudeln', 'mie-nudeln', 'konjak', 'gebratene', 'spaghetteria', 'asia', 'gemüsepasta', 'christmas', 'weihnachts', 'gefüllte', 'erdbeer-torte', 'spinat-ricotta', 'eierteigware'],
});
const saltPepper: RecipeIngredient = { label: 'Salt & pepper', keywords: ['speisesalz', 'meersalz'], staple: true, exclude: ['butter'] };
const salt: RecipeIngredient = { label: 'Salt', keywords: ['speisesalz', 'meersalz'], staple: true, exclude: ['butter'] };

// 'marzipan': EDEKA's "Marzipan-kartoffeln" are sweets filed under vegetables;
// 'bratkartoffel': E center's ready-fried potatoes are not raw ones.
const POTATO_EXCLUDE = ['süßkartoffel', 'rösti', 'chips', 'salat', 'puffer', 'reibekuchen', 'marzipan', 'bratkartoffel', 'auflauf', 'brot', 'knödel', 'klöße', 'püree', 'mal anders', 'wedges', 'herzoginkartoffel'];
const POTATOES = (qty: string): RecipeIngredient => ({ label: 'Potatoes', keywords: ['speisekartoffeln', 'kartoffeln'], qty, exclude: POTATO_EXCLUDE });
// 'schale': REWE's "Dr. Oetker Finesse Zitronenschale" is baking zest, not a lemon.
const LEMON = (qty: string): RecipeIngredient => ({ label: 'Lemon', keywords: ['zitronen'], qty, exclude: ['schale', 'saft', 'tee', 'limo', 'kuchen', 'aroma'] });
const TOMATOES = (qty: string, label = 'Cherry tomatoes'): RecipeIngredient => ({
  label,
  keywords: ['rispentomaten', 'cherrystrauchtomaten', 'dattelcherrytomaten', 'cherrytomaten', 'pflaumentomaten'],
  qty,
  exclude: ['getrocknet', 'sauce', 'mozzarella'],
});
// 'montagnolo': REWE's "Käserei Champignon Montagnolo" is a cheese, not a mushroom.
const MUSHROOMS = (qty: string): RecipeIngredient => ({ label: 'Mushrooms', keywords: ['champignons'], qty, exclude: ['creme', 'suppe', 'sauce', 'cambozola', 'pfanne', 'montagnolo'] });
const POINTED_PEPPER = (qty: string): RecipeIngredient => ({
  label: 'Red pointed peppers',
  keywords: ['spitzpaprika'],
  qty,
  exclude: ['gefüllt', 'creme', 'antipasti', 'eingelegt'],
});
const BROCCOLI = (qty: string): RecipeIngredient => ({ label: 'Broccoli', keywords: ['brokkoli', 'broccoli'], qty, exclude: ['stangenbrokkoli', 'bimi', 'auflauf', 'schinkensalat', 'reis &'] });
const SPRING_ONIONS = (qty: string): RecipeIngredient => ({ label: 'Spring onions', keywords: ['lauchzwiebel'], qty });
const ROLLS = (qty: string, label = 'Crusty rolls'): RecipeIngredient => ({ label, keywords: ['brötchen'], qty, exclude: ['protein', 'laugen', 'burger', 'aufback'] });
const GRANA: RecipeIngredient = { label: 'Grana Padano', keywords: ['grana padano'], qty: '60 g' };
const ALMOND_BUTTER = (qty: string): RecipeIngredient => ({ label: 'White almond butter', keywords: ['mandelmus'], qty });

export const RECIPES: RecipesData = {
  generatedFor: '10115',
  generatedAt: '2026-11-29',
  recipes: [
    // ---- single store: ALDI ----
    {
      id: 'aldi-lachs-ofenkartoffeln-zucchini-zaziki',
      title: 'Roast Salmon with Potatoes, Zucchini & Tzatziki',
      summary: 'Salmon fillets roasted on a tray of crisp potatoes and zucchini, served with cool, garlicky tzatziki.',
      servings: 2,
      timeMinutes: 40,
      tags: ['pescatarian', 'greek', 'dinner'],
      ingredients: [
        { label: 'Salmon fillets', keywords: ['lachsrückenfilet', 'lachsfilet'], qty: '2', exclude: ['vegan', 'schinken', 'blätterteig', 'räucher', 'trüffel', 'stremel', 'lasagne', 'kasseler', 'gravad'] },
        POTATOES('500 g'),
        { label: 'Zucchini', keywords: ['zucchini'], qty: '1', exclude: ['puffer', 'nudeln', 'spaghetti', 'saaten'] },
        { label: 'Tzatziki', keywords: ['zaziki', 'tzatziki'], qty: '150 g' },
        oil('3 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Heat the oven to 220 °C. Cut the potatoes into wedges, toss with 2 tbsp oil and salt and roast for 20 minutes.',
        'Slice the zucchini into thick half-moons, add them to the tray, sit the seasoned salmon on top and drizzle with the rest of the oil.',
        'Roast 12–15 minutes more until the salmon just flakes, and serve with a big spoonful of tzatziki.',
      ],
    },
    {
      id: 'aldi-gnocchi-pesto-tomaten-burrata',
      title: 'Pesto Gnocchi with Blistered Tomatoes & Burrata',
      summary: 'Pan-fried gnocchi tossed in basil pesto with blistered cherry tomatoes, crowned with a torn, creamy burrata.',
      servings: 2,
      timeMinutes: 20,
      tags: ['vegetarian', 'italian', 'lunch'],
      ingredients: [
        { label: 'Gnocchi', keywords: ['gnocchi'], qty: '500 g', exclude: ['auflauf', 'pfanne'] },
        { label: 'Basil pesto', keywords: ['pesto'], qty: '3 tbsp', exclude: ['rosso', 'spaghetteria'] },
        TOMATOES('250 g'),
        { label: 'Burrata', keywords: ['burrata'], qty: '1' },
        oil('2 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Fry the gnocchi in the oil over medium-high heat for 6–8 minutes, turning, until golden.',
        'Add the tomatoes and cook 3 minutes until they start to burst, then take off the heat and stir through the pesto.',
        'Tip onto plates, tear the burrata over the top and finish with black pepper.',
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
      id: 'edeka-rindergulasch-eierspaetzle',
      title: 'Beef Goulash with Egg Spätzle',
      summary: 'Chunks of beef braised slowly with a mountain of onions until meltingly tender, served over buttered egg spätzle with spring onions.',
      servings: 4,
      timeMinutes: 120,
      tags: ['meat', 'hungarian', 'dinner'],
      ingredients: [
        { label: 'Beef goulash meat', keywords: ['rindergulasch', 'gulasch'], qty: '800 g', exclude: ['suppe', 'dose', 'fix', 'vegan'] },
        { label: 'Egg spätzle', keywords: ['eierspätzle', 'spätzle'], qty: '500 g', exclude: ['käse', 'pfanne'] },
        SPRING_ONIONS('1 bunch'),
        onion('4', 'Onions'),
        garlic('2 cloves'),
        flour('1 tbsp'),
        butter('1 tbsp'),
        oil('2 tbsp'),
        saltPepper,
      ],
      steps: [
        'Brown the beef in batches in the oil, then add the sliced onions and cook them down for 15 minutes until soft and golden.',
        'Stir in the garlic and flour, pour in 600 ml water, season, cover and simmer gently for about 1½ hours until the beef is tender.',
        'Cook the spätzle as the pack says, toss with the butter and serve under the goulash with sliced spring onions.',
      ],
    },
    {
      id: 'edeka-skyr-overnight-oats-erdbeeren-kiwi',
      title: 'Skyr Overnight Oats with Strawberries & Kiwi',
      summary: 'Oats soaked overnight in thick skyr and milk, topped in the morning with fresh strawberries and golden kiwi.',
      servings: 2,
      timeMinutes: 10,
      tags: ['vegetarian', 'scandinavian', 'breakfast'],
      ingredients: [
        { label: 'Rolled oats', keywords: ['haferflocken'], qty: '100 g', exclude: ['riegel', 'drink', 'keks'] },
        { label: 'Plain skyr', keywords: ['skyr'], qty: '300 g', exclude: ['drink', 'vanille', 'protein', 'erdbeer', 'heidelbeer'] },
        { label: 'Strawberries', keywords: ['erdbeeren'], qty: '200 g', exclude: ['torte', 'schoko', 'joghurt', 'drink', 'konfitüre', 'actimel', 'zwerge', 'tee'] },
        { label: 'Gold kiwis', keywords: ['kiwi'], qty: '2', exclude: ['saft', 'drink'] },
        milk('150 ml'),
        sugar('1 tbsp'),
      ],
      steps: [
        'Stir the oats, skyr, milk and sugar together, divide between two jars and refrigerate overnight.',
        'In the morning, halve the strawberries and peel and slice the kiwis.',
        'Pile the fruit on the oats and eat straight from the jar.',
      ],
    },

    // ---- single store: E center ----
    {
      id: 'edeka-center-haehnchen-brokkoli-champignons-reis',
      title: 'Chicken, Broccoli & Mushroom Stir-Fry with Rice',
      summary: 'Strips of chicken breast flash-fried with broccoli florets and white mushrooms in a garlicky pan glaze, over fluffy rice.',
      servings: 3,
      timeMinutes: 25,
      tags: ['meat', 'chinese', 'dinner'],
      ingredients: [
        { label: 'Chicken breast', keywords: ['hähnchenbrustfilet', 'hähnchen-brustfilet', 'hähnchen brustfilet'], qty: '450 g', exclude: ['vegan', 'cordon', 'paniert', 'nuggets'] },
        BROCCOLI('1 head'),
        MUSHROOMS('250 g'),
        rice('200 g'),
        garlic('3 cloves'),
        onion('1'),
        sugar('1 tsp'),
        oil('3 tbsp'),
        saltPepper,
      ],
      steps: [
        'Cook the rice. Slice the chicken into strips, cut the broccoli into small florets and quarter the mushrooms.',
        'Fry the chicken in 2 tbsp very hot oil until browned and cooked through; set aside. Add the rest of the oil, the broccoli, mushrooms and sliced onion with a splash of water and stir-fry 5 minutes.',
        'Return the chicken with the garlic, sugar and 3 tbsp water, toss until glossy, season and serve over the rice.',
      ],
    },
    {
      id: 'edeka-center-makrele-bagel-gurke',
      title: 'Smoked Mackerel Bagels with Cucumber',
      summary: 'Toasted bagels spread with cream cheese and piled with flaked smoked mackerel, thin cucumber and a squeeze of lemon-sharp pepper.',
      servings: 2,
      timeMinutes: 10,
      tags: ['pescatarian', 'scandinavian', 'lunch'],
      ingredients: [
        { label: 'Bagels', keywords: ['bagel'], qty: '2' },
        { label: 'Smoked mackerel', keywords: ['makrele'], qty: '150 g', exclude: ['tomate', 'dose', 'creme', 'salat'] },
        { label: 'Cucumber', keywords: ['salatgurke', 'gurke'], qty: '½', exclude: ['gewürz', 'kühne', 'spreelinge', 'eingelegt', 'essig', 'gurkensalat'] },
        { label: 'Cream cheese', keywords: ['frischkäse'], qty: '4 tbsp', exclude: ['vegan', 'torte', 'kuchen'] },
        onion('¼', 'Red onion'),
        saltPepper,
      ],
      steps: [
        'Split and toast the bagels, then spread them with the cream cheese.',
        'Flake the mackerel off its skin and slice the cucumber and onion very thinly.',
        'Layer cucumber, mackerel and onion on the bagels and finish with plenty of black pepper.',
      ],
    },

    // ---- single store: Lidl ----
    {
      id: 'lidl-rindersteak-kartoffeln-spitzpaprika-dijon',
      title: 'Seared Beef Steak with Crushed Potatoes, Peppers & Dijon',
      summary: 'A hard-seared rump steak sliced over crushed garlic potatoes and blistered sweet pointed peppers, with a sharp Dijon pan sauce.',
      servings: 2,
      timeMinutes: 35,
      tags: ['meat', 'argentinian', 'dinner'],
      ingredients: [
        { label: 'Beef steaks', keywords: ['rindersteak', 'rumpsteak'], qty: '2', exclude: ['vegan'] },
        POTATOES('600 g'),
        POINTED_PEPPER('3'),
        { label: 'Dijon mustard', keywords: ['dijon', 'senf'], qty: '1 tbsp', exclude: ['sauce', 'soße', 'gurke', 'dressing', 'hering', 'matjes', 'honig'] },
        garlic('2 cloves'),
        butter('1 tbsp'),
        oil('3 tbsp'),
        saltPepper,
      ],
      steps: [
        'Boil the potatoes until tender, drain and crush them roughly with 1 tbsp oil, the crushed garlic and salt.',
        'Blister the halved peppers in 1 tbsp oil in a very hot pan, then set aside; sear the seasoned steaks in the last oil for 3 minutes a side and rest them.',
        'Off the heat, whisk the butter, mustard and 3 tbsp water into the pan juices; slice the steak and serve it over the potatoes and peppers with the sauce.',
      ],
    },
    {
      id: 'lidl-griechischer-salat-weisskaese',
      title: 'Greek-Style Salad with White Cheese',
      summary: 'Crisp romaine, sweet cherry tomatoes and red pointed pepper with red onion and a crumbly block of brined white cheese.',
      servings: 2,
      timeMinutes: 10,
      tags: ['vegetarian', 'greek', 'lunch'],
      ingredients: [
        { label: 'Mini romaine', keywords: ['romana', 'romasalat'], qty: '2' },
        TOMATOES('250 g'),
        POINTED_PEPPER('1'),
        { label: 'White brined cheese', keywords: ['weißkäse', 'hirtenkäse', 'schafskäse'], qty: '200 g', exclude: ['back-', 'creme', 'paprika'] },
        onion('1', 'Red onion'),
        oil('4 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Cut the romaine into wide ribbons, halve the tomatoes and slice the pepper and onion into thin rings.',
        'Toss the vegetables with the oil, salt and pepper.',
        'Crumble the cheese over the top in big chunks and grind over more pepper.',
      ],
    },

    // ---- single store: Penny ----
    {
      id: 'penny-avocado-tomate-broetchen',
      title: 'Lemony Avocado & Tomato Rolls',
      summary: 'Warm crusty rolls heaped with lemon-crushed avocado and sliced vine tomatoes, finished with olive oil and black pepper.',
      servings: 2,
      timeMinutes: 10,
      tags: ['vegan', 'mexican', 'breakfast'],
      ingredients: [
        { label: 'Avocados', keywords: ['avocado'], qty: '2', exclude: ['creme', 'öl', 'dip'] },
        TOMATOES('2', 'Vine tomatoes'),
        LEMON('½'),
        ROLLS('4'),
        oil('1 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Warm the rolls in the oven and split them.',
        'Mash the avocado with the lemon juice and a pinch of salt; slice the tomatoes.',
        'Spread the avocado on the rolls, top with the tomatoes, drizzle with oil and grind over pepper.',
      ],
    },
    {
      id: 'penny-putenbaellchen-tomate-grana',
      title: 'Turkey Meatballs in Fresh Tomato Sauce with Grana Padano',
      summary: 'Light turkey meatballs simmered in a quick sauce of cooked-down vine tomatoes and garlic, over pasta with plenty of Grana Padano.',
      servings: 3,
      timeMinutes: 35,
      tags: ['meat', 'italian', 'dinner'],
      ingredients: [
        { label: 'Minced turkey', keywords: ['puten-hackfleisch', 'putenhackfleisch', 'putenhack'], qty: '400 g' },
        TOMATOES('600 g', 'Vine tomatoes'),
        GRANA,
        pasta('300 g'),
        eggs('1'),
        onion('1'),
        garlic('3 cloves'),
        oil('3 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Mix the turkey with the egg, half the grated cheese, salt and pepper and roll into walnut-sized balls; brown them in 1 tbsp oil and set aside.',
        'Soften the chopped onion and garlic in the rest of the oil, add the chopped tomatoes with a splash of water and simmer 10 minutes until saucy; return the meatballs for 10 minutes more.',
        'Cook the pasta, toss with the sauce and meatballs and serve with the rest of the cheese.',
      ],
    },

    // ---- single store: REWE ----
    {
      id: 'rewe-kabeljau-rosenkohl-kartoffeln',
      title: 'Cod with Browned Brussels Sprouts & Brown-Butter Potatoes',
      summary: 'Flaky pan-roasted cod loin with caramelised Brussels sprouts and boiled potatoes, all spooned with nutty brown butter.',
      servings: 2,
      timeMinutes: 35,
      tags: ['pescatarian', 'german', 'dinner'],
      ingredients: [
        { label: 'Cod loin', keywords: ['kabeljau'], qty: '2 pieces', exclude: ['stäbchen', 'paniert', 'backfisch', 'knusper'] },
        { label: 'Brussels sprouts', keywords: ['rosenkohl'], qty: '400 g', exclude: ['auflauf', 'rahm'] },
        POTATOES('500 g'),
        butter('3 tbsp'),
        oil('2 tbsp'),
        saltPepper,
      ],
      steps: [
        'Boil the potatoes in salted water for about 20 minutes; halve the sprouts and blanch them for 3 minutes in the same pot.',
        'Fry the sprouts cut side down in 1 tbsp oil until deeply browned; push aside, add the rest of the oil and cook the seasoned cod 3–4 minutes a side.',
        'Melt the butter until it foams and smells nutty, then spoon it over the fish, sprouts and potatoes.',
      ],
    },
    {
      id: 'rewe-fusilli-cherrytomaten-bufala',
      title: 'Fusilli with Roasted Cherry Tomatoes & Buffalo Mozzarella',
      summary: 'Fusilli tossed with sweet, jammy roasted cherry tomatoes and garlic, topped with torn mini buffalo mozzarella.',
      servings: 2,
      timeMinutes: 25,
      tags: ['vegetarian', 'italian', 'lunch'],
      ingredients: [
        { label: 'Fusilli', keywords: ['fusilli'], qty: '250 g', exclude: ['sauce', 'fertig'] },
        TOMATOES('300 g'),
        { label: 'Buffalo mozzarella', keywords: ['mozzarella'], qty: '125 g', exclude: ['pizza', 'sticks', 'gefüllte', 'fächer'] },
        garlic('3 cloves'),
        oil('4 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Heat the oven to 200 °C. Roast the tomatoes with the sliced garlic, oil and salt for 15 minutes until they burst.',
        'Meanwhile boil the fusilli in well-salted water.',
        'Toss the pasta with the tomatoes and their juices plus a splash of cooking water, and tear the mozzarella over the top.',
      ],
    },

    // ---- single store: Rossmann (pantry shelf only — both lean on staples) ----
    {
      id: 'rossmann-mandelmus-nudeln',
      title: 'Garlicky Almond-Butter Noodles',
      summary: 'Noodles coated in a silky white almond-butter sauce with a touch of sugar, sharpened with garlic and plenty of black pepper.',
      servings: 2,
      timeMinutes: 15,
      tags: ['vegan', 'asian', 'dinner'],
      ingredients: [
        ALMOND_BUTTER('4 tbsp'),
        pasta('250 g', 'Spaghetti or noodles'),
        garlic('2 cloves'),
        onion('1'),
        sugar('1 tsp'),
        oil('1 tbsp'),
        saltPepper,
      ],
      steps: [
        'Boil the pasta; save a mug of the cooking water before draining.',
        'Soften the finely chopped onion and garlic in the oil, then take off the heat and whisk in the almond butter, sugar and enough cooking water to make a pourable sauce.',
        'Toss the noodles through the sauce, season with salt and lots of pepper, and serve warm or cold.',
      ],
    },
    {
      id: 'rossmann-pfannkuchen-mandelmus-manuka',
      title: 'Fluffy Pancakes with Almond Butter & Manuka Honey',
      summary: 'A stack of thick American-style pancakes, spread with warm white almond butter and drizzled with manuka honey.',
      servings: 2,
      timeMinutes: 20,
      tags: ['vegetarian', 'american', 'breakfast'],
      ingredients: [
        ALMOND_BUTTER('3 tbsp'),
        { label: 'Manuka honey', keywords: ['manuka'], qty: '2 tbsp' },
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
        'Stack the pancakes, spread the top with almond butter so it melts in, and drizzle over the honey.',
      ],
    },

    // ---- two stores ----
    {
      id: 'aldi-rewe-rinderrouladen-rotkohl',
      title: 'Beef Rouladen with Red Cabbage & Potatoes',
      summary: 'Classic beef rolls filled with carrot, celeriac and onion, slowly braised in their gravy, with sweet-sour red cabbage and boiled potatoes.',
      servings: 4,
      timeMinutes: 120,
      tags: ['meat', 'german', 'dinner'],
      ingredients: [
        { label: 'Beef rouladen', keywords: ['rinder-rouladen', 'rinderrouladen', 'rinderroulade'], qty: '4', exclude: ['sauce'] },
        { label: 'Red cabbage', keywords: ['rotkohl'], qty: '½ head', exclude: ['salat'] },
        { label: 'Carrots', keywords: ['speisemöhren', 'möhren', 'karotten'], qty: '2', exclude: ['saft', 'salat', 'kuchen'] },
        { label: 'Celeriac', keywords: ['knollensellerie', 'sellerie'], qty: '¼', exclude: ['salat', 'saft'] },
        POTATOES('800 g'),
        onion('3', 'Onions'),
        sugar('1 tbsp'),
        flour('1 tbsp'),
        oil('3 tbsp'),
        saltPepper,
      ],
      steps: [
        'Cut the carrots and celeriac into thin batons. Season the rouladen, lay vegetables and sliced onion on each, roll up tightly and secure with toothpicks.',
        'Brown them in 2 tbsp oil, add 500 ml water, cover and braise gently for 90 minutes; thicken the gravy with the flour stirred into a little cold water. Meanwhile shred the red cabbage and braise it with an onion, the sugar, the last oil, a splash of water and salt for 45 minutes.',
        'Boil the potatoes for the last 25 minutes and serve everything with the gravy.',
      ],
    },
    {
      id: 'edeka-lidl-hokkaido-brokkoli-spitzpaprika',
      title: 'Roast Hokkaido, Broccoli & Pointed Pepper Rice Bowl',
      summary: 'Sweet roasted Hokkaido wedges, charred broccoli and pointed peppers over garlic rice, scattered with fresh spring onions.',
      servings: 3,
      timeMinutes: 40,
      tags: ['vegan', 'asian', 'lunch'],
      ingredients: [
        { label: 'Hokkaido squash', keywords: ['hokkaido'], qty: '1 small' },
        BROCCOLI('1 head'),
        POINTED_PEPPER('2'),
        SPRING_ONIONS('1 bunch'),
        rice('200 g'),
        garlic('2 cloves'),
        oil('3 tbsp'),
        saltPepper,
      ],
      steps: [
        'Heat the oven to 220 °C. Seed the squash (no need to peel) and cut it into wedges; toss with 2 tbsp oil and salt and roast for 15 minutes.',
        'Add the broccoli florets and sliced peppers to the tray and roast 15 minutes more until charred at the edges. Meanwhile cook the rice.',
        'Stir the crushed garlic and the last oil through the hot rice, top with the vegetables and the sliced spring onions.',
      ],
    },
    {
      id: 'edeka-center-penny-joghurt-granatapfel-banane',
      title: 'Greek Yoghurt with Pomegranate, Banana & Toasted Oats',
      summary: 'Thick Greek-style yoghurt topped with jewel-bright pomegranate seeds, sliced banana and oats toasted crisp with a little sugar.',
      servings: 2,
      timeMinutes: 10,
      tags: ['vegetarian', 'middle-eastern', 'breakfast'],
      ingredients: [
        { label: 'Greek-style yoghurt', keywords: ['griechischer art', 'griechischer joghurt'], qty: '400 g' },
        { label: 'Pomegranate seeds', keywords: ['granatapfelkerne', 'granatapfel'], qty: '100 g', exclude: ['saft', 'tee', 'drink'] },
        { label: 'Bananas', keywords: ['bananen'], qty: '2', exclude: ['chips', 'kirsch', 'getränk', 'saft', 'milch', 'brot', 'quetsch', 'zwerge'] },
        { label: 'Rolled oats', keywords: ['haferflocken'], qty: '4 tbsp', exclude: ['riegel', 'drink', 'keks'] },
        sugar('1 tbsp'),
        butter('1 tsp'),
      ],
      steps: [
        'Toast the oats in the butter in a dry pan for 3–4 minutes, sprinkle over the sugar and stir until it melts and clusters; let them cool.',
        'Spoon the yoghurt into two bowls and slice the bananas over the top.',
        'Scatter with the pomegranate seeds and the crunchy oats.',
      ],
    },
    {
      id: 'lidl-rewe-haehnchen-wraps-eisberg',
      title: 'Spiced Chicken Wraps with Iceberg & Cherry Tomatoes',
      summary: 'Paprika-and-garlic seared chicken breast rolled into warm wraps with crunchy iceberg and juicy cherry tomatoes.',
      servings: 2,
      timeMinutes: 20,
      tags: ['meat', 'mexican', 'lunch'],
      ingredients: [
        { label: 'Chicken breast', keywords: ['hähnchen-brustfilet', 'hähnchen brustfilet', 'hähnchenbrustfilet'], qty: '300 g', exclude: ['vegan', 'cordon', 'paniert', 'nuggets'] },
        { label: 'Wraps', keywords: ['wraps', 'tortilla'], qty: '4', exclude: ['chips'] },
        { label: 'Iceberg lettuce', keywords: ['eisbergsalat', 'eisberg'], qty: '¼ head' },
        TOMATOES('200 g'),
        garlic('2 cloves'),
        onion('½', 'Red onion'),
        oil('2 tbsp'),
        saltPepper,
      ],
      steps: [
        'Slice the chicken thinly, toss with the crushed garlic, salt, pepper and a good pinch of paprika, and fry in the oil over high heat for 5–6 minutes until cooked through.',
        'Shred the iceberg, halve the tomatoes and slice the onion thinly. Warm the wraps in a dry pan.',
        'Fill each wrap with lettuce, chicken, tomatoes and onion and roll up tightly.',
      ],
    },
    {
      id: 'aldi-penny-shakshuka-spitzpaprika-feta',
      title: 'Pepper & Tomato Shakshuka with Feta',
      summary: 'Eggs poached in a smoky sauce of sweet pointed peppers and fresh tomatoes, crumbled with feta and served with crusty rolls for dipping.',
      servings: 2,
      timeMinutes: 30,
      tags: ['vegetarian', 'north-african', 'breakfast'],
      ingredients: [
        POINTED_PEPPER('2'),
        TOMATOES('400 g', 'Vine tomatoes'),
        { label: 'Feta', keywords: ['feta'], qty: '100 g', exclude: ['creme', 'paprika', 'dip'] },
        ROLLS('4'),
        eggs('4'),
        onion('1'),
        garlic('2 cloves'),
        oil('2 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Soften the sliced onion and peppers in the oil for 8 minutes, add the garlic and the chopped tomatoes and simmer 10 minutes into a thick sauce; season well.',
        'Make four hollows, crack in the eggs, cover and cook gently for 5–7 minutes until the whites are set.',
        'Crumble over the feta and serve straight from the pan with the warm rolls.',
      ],
    },
  ],
};
