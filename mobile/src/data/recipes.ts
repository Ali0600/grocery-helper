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

// Salmon fillet/steak guard shared by the fresh-salmon recipes (smoked, cured and
// "-schinken-art" lines are different products).
const FRESH_SALMON_EXCLUDE = ['vegan', 'schinken', 'blätterteig', 'räucher', 'trüffel', 'stremel', 'lasagne', 'kasseler', 'gravad', 'rauch'];

export const RECIPES: RecipesData = {
  generatedFor: '10115',
  generatedAt: '2026-12-06',
  recipes: [
    // ---- single store: ALDI ----
    {
      id: 'aldi-rindergulasch-suppengemuese-kartoffeln',
      title: 'Hearty Beef Goulash Stew with Root Veg',
      summary: 'Slow-simmered beef goulash with soup vegetables and potatoes, thickened by its own gravy.',
      servings: 3,
      timeMinutes: 90,
      tags: ['meat', 'german', 'dinner'],
      ingredients: [
        { label: 'Beef goulash meat', keywords: ['rindergulasch'], qty: '500 g', exclude: ['suppe', 'konserve'] },
        { label: 'Soup vegetables', keywords: ['suppengemüse'], qty: '1 bunch' },
        POTATOES('500 g'),
        onion('2'),
        garlic('2 cloves'),
        oil('2 tbsp'),
        saltPepper,
      ],
      steps: [
        'Brown the goulash in hot oil in batches, then set aside. Soften the diced onion and garlic in the same pot.',
        'Return the meat, add the chopped soup vegetables and enough water to just cover. Simmer gently, lid on, for 1 hour.',
        'Add the potato chunks and cook 20 minutes more until the meat is tender and the gravy has thickened. Season well.',
      ],
    },
    {
      id: 'aldi-porree-champignons-sahne-pasta',
      title: 'Creamy Leek & Mushroom Pasta Bake',
      summary: 'Leeks and mushrooms in a light cream sauce tossed through pasta and grilled under a blanket of Gouda.',
      servings: 3,
      timeMinutes: 35,
      tags: ['vegetarian', 'german', 'dinner'],
      ingredients: [
        { label: 'Leeks', keywords: ['porree'], qty: '2' },
        MUSHROOMS('250 g'),
        { label: 'Cream', keywords: ['schlagsahne'], qty: '200 ml', exclude: ['cremefine', 'torte'] },
        { label: 'Gouda', keywords: ['gouda'], qty: '100 g' },
        pasta('300 g'),
        garlic('1 clove'),
        butter('1 tbsp'),
        saltPepper,
      ],
      steps: [
        'Cook the pasta until just shy of done. Slice the leeks and mushrooms and fry in the butter with the garlic for 8 minutes.',
        'Pour in the cream, simmer 3 minutes, then toss with the drained pasta and season.',
        'Tip into a baking dish, cover with grated Gouda and grill until bubbling and golden.',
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
        { label: 'Cranberry-strawberry fruit tea', keywords: ['früchtetee'], qty: '2 tbsp', exclude: ['sport'] },
        eggs('4'),
        flour('150 g'),
        milk('250 ml'),
        sugar('4 tbsp'),
        butter('2 tbsp'),
      ],
      steps: [
        'Steep the fruit tea in 200 ml boiling water for 10 minutes, strain, then simmer with 2 tbsp sugar until syrupy.',
        'Whisk the egg yolks with the milk and flour; fold in the stiffly beaten whites.',
        'Pour into a buttered pan, cook until set underneath, tear into pieces with two forks, sprinkle with the remaining sugar and fry until golden. Serve with the syrup.',
      ],
    },

    // ---- single store: EDEKA ----
    {
      id: 'edeka-lachsfilet-brokkoli-hollandaise',
      title: 'Salmon Fillet with Broccoli, Rice & Hollandaise',
      summary: 'Pan-seared salmon on steamed broccoli and rice, finished with a spoonful of silky hollandaise.',
      servings: 2,
      timeMinutes: 25,
      tags: ['pescatarian', 'german', 'dinner'],
      ingredients: [
        { label: 'Salmon fillets', keywords: ['lachsfilet'], qty: '2', exclude: FRESH_SALMON_EXCLUDE },
        BROCCOLI('300 g'),
        { label: 'Hollandaise sauce', keywords: ['sauce hollandaise'], qty: '1 pack' },
        rice('200 g'),
        butter('1 tbsp'),
        saltPepper,
      ],
      steps: [
        'Cook the rice. Steam the broccoli florets for 5 minutes until bright green.',
        'Season the salmon and sear in the butter, skin side down, 4 minutes; flip and cook 2 more.',
        'Warm the hollandaise, plate the rice, broccoli and salmon and spoon the sauce over.',
      ],
    },
    {
      id: 'edeka-pesto-pasta-zucchini-pecorino',
      title: 'Pesto Pasta with Roasted Zucchini, Peppers & Pecorino',
      summary: 'Roasted zucchini and sweet pointed peppers folded through pesto pasta and showered with sharp pecorino.',
      servings: 2,
      timeMinutes: 30,
      tags: ['vegetarian', 'italian', 'dinner'],
      ingredients: [
        { label: 'Zucchini', keywords: ['zucchini'], qty: '1', exclude: ['puffer', 'nudeln', 'spaghetti', 'saaten'] },
        POINTED_PEPPER('2'),
        { label: 'Basil pesto', keywords: ['pesto'], qty: '3 tbsp', exclude: ['rosso', 'spaghetteria'] },
        { label: 'Pecorino Romano', keywords: ['pecorino'], qty: '40 g' },
        pasta('250 g'),
        oil('2 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Heat the oven to 220 °C. Toss the sliced zucchini and peppers in oil and salt and roast 20 minutes until charred at the edges.',
        'Cook the pasta, reserving a cup of its water.',
        'Toss pasta, vegetables and pesto with a splash of pasta water, then grate over the pecorino.',
      ],
    },

    // ---- single store: E center ----
    {
      id: 'edeka-center-haehnchenschenkel-rotkohl-moehren',
      title: 'Tray-Roast Chicken Legs with Red Cabbage & Carrots',
      summary: 'Crisp-skinned chicken legs roasted over wedges of red cabbage and carrots that soak up all the juices.',
      servings: 2,
      timeMinutes: 55,
      tags: ['meat', 'german', 'dinner'],
      ingredients: [
        { label: 'Chicken legs', keywords: ['hähnchenschenkel'], qty: '4' },
        { label: 'Red cabbage', keywords: ['rotkohl'], qty: '400 g', exclude: ['apfel', 'glas'] },
        { label: 'Carrots', keywords: ['speisemöhren'], qty: '300 g' },
        onion('1'),
        oil('3 tbsp'),
        saltPepper,
      ],
      steps: [
        'Heat the oven to 210 °C. Cut the cabbage into wedges, the carrots into batons and the onion into quarters; toss in oil and salt on a deep tray.',
        'Rub the chicken legs with oil, salt and pepper and set them on top, skin side up.',
        'Roast 45 minutes, until the skin is crisp and the vegetables are tender and caramelised.',
      ],
    },
    {
      id: 'edeka-center-lachssteak-gurken-tomaten',
      title: 'Pan-Fried Salmon Steak with Cucumber-Tomato Salad',
      summary: 'A crisp-edged salmon steak beside a cool, crunchy cucumber and tomato salad.',
      servings: 2,
      timeMinutes: 20,
      tags: ['pescatarian', 'mediterranean', 'dinner'],
      ingredients: [
        { label: 'Salmon steaks', keywords: ['lachssteak'], qty: '2', exclude: FRESH_SALMON_EXCLUDE },
        { label: 'Cucumber', keywords: ['salatgurke'], qty: '1' },
        TOMATOES('200 g', 'Plum tomatoes'),
        onion('0.5', 'Red onion'),
        oil('3 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Slice the cucumber, halve the tomatoes and thinly slice the onion; dress with 2 tbsp oil, salt and pepper.',
        'Season the salmon steaks and fry in the remaining oil 4 minutes per side until just cooked through.',
        'Serve the steaks on the salad with any pan juices spooned over.',
      ],
    },

    // ---- single store: Lidl ----
    {
      id: 'lidl-haehnchen-pak-choi-champignons',
      title: 'Chicken, Pak Choi & Mushroom Stir-Fry',
      summary: 'Thin chicken schnitzel strips flash-fried with pak choi and browned mushrooms, served over rice.',
      servings: 2,
      timeMinutes: 25,
      tags: ['meat', 'asian', 'dinner'],
      ingredients: [
        { label: 'Chicken schnitzel', keywords: ['hähnchen-minutenschnitzel'], qty: '400 g' },
        { label: 'Pak choi', keywords: ['pak choi', 'pak-choi'], qty: '2 heads' },
        MUSHROOMS('200 g'),
        rice('200 g'),
        garlic('2 cloves'),
        oil('2 tbsp'),
        saltPepper,
      ],
      steps: [
        'Cook the rice. Slice the chicken into strips and the mushrooms and pak choi into chunky pieces.',
        'Stir-fry the chicken in very hot oil for 4 minutes, then add the mushrooms and garlic for 3 more.',
        'Add the pak choi, toss 2 minutes until just wilted, season and serve over the rice.',
      ],
    },
    {
      id: 'lidl-joghurt-bowl-kiwi-mango',
      title: 'Yoghurt Bowl with Kiwi, Mango & Mandarin',
      summary: 'Thick creamy yoghurt piled with juicy kiwi, mango and mandarin segments for a bright winter breakfast.',
      servings: 2,
      timeMinutes: 10,
      tags: ['vegetarian', 'international', 'breakfast'],
      ingredients: [
        { label: 'Yoghurt', keywords: ['milbona joghurt'], qty: '500 g' },
        { label: 'Kiwi', keywords: ['kiwi'], qty: '2', exclude: ['joghurt', 'saft', 'drink'] },
        { label: 'Mango', keywords: ['mango'], qty: '1', exclude: ['sauce', 'chutney', 'joghurt', 'saft'] },
        { label: 'Mandarins', keywords: ['mandarinen', 'clementinen'], qty: '3', exclude: ['dose', 'saft'] },
      ],
      steps: [
        'Peel and dice the kiwi and mango; peel and segment the mandarins.',
        'Spoon the yoghurt into two bowls and arrange the fruit on top.',
        'Eat straight away, or add granola if you have some.',
      ],
    },

    // ---- single store: Penny ----
    {
      id: 'penny-drillinge-prinzessbohnen-champignons',
      title: 'Roasted Baby Potatoes with Green Beans, Mushrooms & Peppers',
      summary: 'A one-tray vegan dinner: crispy baby potatoes, snappy beans, mushrooms and sweet peppers with a squeeze of lemon.',
      servings: 2,
      timeMinutes: 40,
      tags: ['vegan', 'german', 'dinner'],
      ingredients: [
        POTATOES('500 g'),
        { label: 'Green beans', keywords: ['prinzessbohnen'], qty: '200 g' },
        MUSHROOMS('200 g'),
        { label: 'Mixed peppers', keywords: ['paprika-mix'], qty: '1 pack' },
        LEMON('1'),
        garlic('2 cloves'),
        oil('3 tbsp'),
        saltPepper,
      ],
      steps: [
        'Heat the oven to 220 °C. Halve the potatoes and roast in oil and salt for 15 minutes.',
        'Add the trimmed beans, halved mushrooms, sliced peppers and crushed garlic and roast 20 minutes more.',
        'Finish with a good squeeze of lemon juice and plenty of pepper.',
      ],
    },
    {
      id: 'penny-geschnetzeltes-spaetzle-champignons',
      title: 'Creamy Chicken Geschnetzeltes with Spätzle',
      summary: 'Tender strips of chicken and mushrooms in a light cream sauce, ladled over buttery Spätzle.',
      servings: 3,
      timeMinutes: 30,
      tags: ['meat', 'german', 'dinner'],
      ingredients: [
        { label: 'Chicken geschnetzeltes', keywords: ['hähnchen geschnetzeltes', 'puten-geschnetzeltes'], qty: '400 g' },
        MUSHROOMS('250 g'),
        { label: 'Spätzle', keywords: ['spätzle'], qty: '400 g' },
        { label: 'Cooking cream', keywords: ['cremefine'], qty: '200 ml', exclude: ['schlag'] },
        onion('1'),
        butter('1 tbsp'),
        saltPepper,
      ],
      steps: [
        'Brown the chicken in butter in a hot pan, then add the diced onion and sliced mushrooms and cook 5 minutes.',
        'Stir in the cooking cream, simmer 5 minutes and season generously.',
        'Warm the Spätzle in a little butter and serve with the creamy chicken on top.',
      ],
    },

    // ---- single store: REWE ----
    {
      id: 'rewe-flammkuchen-raeucherlachs-creme-fraiche',
      title: 'Smoked Salmon Flammkuchen',
      summary: 'Paper-thin crisp Flammkuchen spread with crème fraîche and onion, topped with silky smoked salmon after baking.',
      servings: 2,
      timeMinutes: 25,
      tags: ['pescatarian', 'french', 'dinner'],
      ingredients: [
        { label: 'Flammkuchen dough', keywords: ['flammkuchenteig'], qty: '1 sheet' },
        { label: 'Smoked salmon', keywords: ['räucherlachs', 'räucher-lachs'], qty: '100 g', exclude: ['vegan'] },
        { label: 'Crème fraîche', keywords: ['crème fraîche', 'creme fraiche'], qty: '150 g' },
        onion('1'),
        saltPepper,
      ],
      steps: [
        'Heat the oven to 240 °C. Unroll the dough on its paper and spread with the crème fraîche, leaving a thin border.',
        'Scatter thinly sliced onion over the top, season, and bake 10–12 minutes until blistered and crisp.',
        'Drape the smoked salmon over the hot Flammkuchen and cut into squares.',
      ],
    },
    {
      id: 'rewe-schweinefilet-rosenkohl-kartoffelpueree',
      title: 'Pan-Roasted Pork Fillet with Brussels Sprouts & Mash',
      summary: 'Golden pork medallions beside buttery sprouts and a pillowy mashed potato.',
      servings: 2,
      timeMinutes: 35,
      tags: ['meat', 'german', 'dinner'],
      ingredients: [
        { label: 'Pork fillet', keywords: ['schweine-filet'], qty: '400 g' },
        { label: 'Brussels sprouts', keywords: ['rosenkohl'], qty: '300 g', exclude: ['auflauf', 'suppe'] },
        { label: 'Mashed potato mix', keywords: ['kartoffel püree', 'kartoffelpüree'], qty: '1 pack' },
        milk('300 ml'),
        butter('2 tbsp'),
        saltPepper,
      ],
      steps: [
        'Slice the pork fillet into thick medallions, season and sear in half the butter for 3 minutes per side; rest under foil.',
        'Halve the sprouts and sauté in the same pan until browned and tender, about 8 minutes.',
        'Make the mash with the hot milk and the rest of the butter, and serve everything together.',
      ],
    },

    // ---- two stores ----
    // ALDI + EDEKA
    {
      id: 'aldi-edeka-shakshuka-baguette',
      title: 'Shakshuka with Pointed Peppers & Baguette',
      summary: 'Eggs poached in a spiced tomato and pepper sauce, with crusty baguette for mopping up.',
      servings: 2,
      timeMinutes: 30,
      tags: ['vegetarian', 'middle-eastern', 'breakfast'],
      ingredients: [
        { label: 'Cherry tomatoes', keywords: ['cherrydatteltomaten', 'dattelcherrytomaten', 'cherrytomaten'], qty: '400 g', exclude: ['getrocknet', 'sauce'] },
        POINTED_PEPPER('2'),
        { label: 'Baguette', keywords: ['baguette'], qty: '1', exclude: ['zwiebel', 'knoblauch'] },
        eggs('4'),
        onion('1'),
        garlic('2 cloves'),
        oil('2 tbsp'),
        saltPepper,
      ],
      steps: [
        'Soften the sliced onion, peppers and garlic in oil for 8 minutes, then add the halved tomatoes and simmer 10 minutes until saucy.',
        'Make four wells, crack in the eggs, cover and cook 5 minutes until the whites are set.',
        'Season and serve straight from the pan with torn baguette.',
      ],
    },
    // Lidl + Penny
    {
      id: 'lidl-penny-garnelen-limetten-pasta',
      title: 'Garlic Prawn Pasta with Lime & Tomatoes',
      summary: 'Garlicky king prawns and bursting cherry tomatoes tossed through pasta with a bright squeeze of lime.',
      servings: 2,
      timeMinutes: 25,
      tags: ['pescatarian', 'italian', 'dinner'],
      ingredients: [
        { label: 'Prawns', keywords: ['white tiger garnelen'], qty: '250 g', exclude: ['räucher'] },
        TOMATOES('250 g'),
        { label: 'Limes', keywords: ['limetten'], qty: '2', exclude: ['saft', 'spray', 'limonade'] },
        pasta('250 g'),
        garlic('3 cloves'),
        oil('3 tbsp', 'Olive oil'),
        saltPepper,
      ],
      steps: [
        'Cook the pasta. Fry the sliced garlic in the oil for 30 seconds, then add the prawns and cook 3 minutes until pink.',
        'Add the halved tomatoes and cook until they just collapse, about 3 minutes.',
        'Toss with the drained pasta, the zest and juice of the limes and a splash of pasta water.',
      ],
    },
    // REWE + E center
    {
      id: 'rewe-edeka-center-blumenkohl-curry',
      title: 'Cauliflower, Mushroom & Tomato Curry',
      summary: 'A fragrant vegan curry of cauliflower, mushrooms and tomatoes with fresh ginger, served over rice.',
      servings: 3,
      timeMinutes: 35,
      tags: ['vegan', 'indian', 'dinner'],
      ingredients: [
        { label: 'Cauliflower', keywords: ['blumenkohl'], qty: '1 head', exclude: ['auflauf', 'suppe', 'creme'] },
        { label: 'Fresh ginger', keywords: ['ingwer'], qty: '1 thumb', exclude: ['tee', 'shot', 'limo', 'bier'] },
        MUSHROOMS('200 g'),
        TOMATOES('300 g', 'Plum tomatoes'),
        rice('250 g'),
        onion('1'),
        garlic('3 cloves'),
        oil('2 tbsp'),
        { label: 'Curry powder', keywords: ['currypulver'], qty: '2 tbsp', staple: true },
        saltPepper,
      ],
      steps: [
        'Fry the diced onion, garlic and grated ginger in oil for 5 minutes, then stir in the curry powder for 1 minute.',
        'Add the cauliflower florets, mushrooms and halved tomatoes with a cup of water and simmer, covered, 20 minutes.',
        'Season and serve over fluffy rice.',
      ],
    },
    // ALDI + Penny
    {
      id: 'aldi-penny-chili-rinderhack-mais',
      title: 'Beef & Corn Chili over Rice',
      summary: 'Smoky minced beef chili with sweet corn and mixed peppers, simmered thick and spooned over rice.',
      servings: 4,
      timeMinutes: 45,
      tags: ['meat', 'mexican', 'dinner'],
      ingredients: [
        { label: 'Minced beef', keywords: ['rinderhackfleisch'], qty: '500 g' },
        { label: 'Sweetcorn', keywords: ['sonnenmais'], qty: '1 tin' },
        { label: 'Mixed peppers', keywords: ['paprika-mix'], qty: '1 pack' },
        rice('250 g'),
        onion('2'),
        garlic('3 cloves'),
        oil('2 tbsp'),
        saltPepper,
      ],
      steps: [
        'Brown the beef in oil until crumbly, then add the diced onion and garlic and cook 5 minutes.',
        'Stir in the sliced peppers, drained corn and 200 ml water; season and simmer 25 minutes until thick.',
        'Serve over rice.',
      ],
    },
    // Lidl + REWE
    {
      id: 'lidl-rewe-buttermilch-pfannkuchen-himbeeren',
      title: 'Buttermilk Pancakes with Fresh Raspberries',
      summary: 'Fluffy tangy buttermilk pancakes stacked with fresh raspberries and a dusting of sugar.',
      servings: 3,
      timeMinutes: 25,
      tags: ['vegetarian', 'american', 'breakfast'],
      ingredients: [
        { label: 'Buttermilk', keywords: ['buttermilch'], qty: '300 ml' },
        { label: 'Raspberries', keywords: ['himbeeren'], qty: '125 g', exclude: ['joghurt', 'tee', 'sauce', 'konfitüre', 'eis'] },
        flour('200 g'),
        eggs('2'),
        sugar('2 tbsp'),
        butter('2 tbsp'),
      ],
      steps: [
        'Whisk the buttermilk, eggs and sugar, then stir in the flour just until combined.',
        'Fry ladlefuls in melted butter over medium heat, 2 minutes per side, until golden and puffed.',
        'Stack the pancakes and top with the raspberries and a little extra sugar.',
      ],
    },
  ],
};
