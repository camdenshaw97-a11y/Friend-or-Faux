'use strict';
/*
 * Friend or Faux — the topic cards.
 * Every card here was written for this game. A card is a title line and sixteen word lines:
 *
 *   # Title | a few vague clues that fit almost anything on the card
 *   Word: clue, clue, clue, clue
 *
 * The clues after each word are what the bots say when they know the word, and how they judge
 * whether somebody else's clue fits. Each clue is a single word. The vague clues on the title line
 * are what a bot says when it is the Chameleon and has to bluff.
 * FAMILY cards are safe for all ages. AFTER_DARK cards are PG-13 and are only dealt when the host
 * picks the After Dark cards. To add a card, add a block of seventeen lines.
 */

const FAMILY = `
# Fruit | juicy, sweet, healthy, snack, fresh
Apple: orchard, cider, teacher, crunchy
Banana: peel, monkey, yellow, split
Orange: peel, citrus, juice, segments
Grape: vine, wine, bunch, raisin
Strawberry: shortcake, seeds, jam, patch
Pineapple: spiky, tropical, pizza, rings
Watermelon: picnic, seeds, summer, rind
Lemon: sour, squeeze, zest, pucker
Cherry: pit, stem, topping, blossom
Peach: fuzzy, cobbler, pit, Georgia
Mango: tropical, pit, lassi, sticky
Coconut: palm, husk, flakes, hairy
Kiwi: fuzzy, green, bird, Zealand
Blueberry: muffin, bush, tiny, pancakes
Pear: partridge, gritty, bell, tree
Avocado: toast, guacamole, pit, creamy

# Takeout | greasy, tasty, delivery, lunch, napkins
Pizza: slice, delivery, pepperoni, crust
Burger: patty, bun, grill, pickles
Taco: shell, Tuesday, salsa, crunchy
Hot dog: ballpark, bun, mustard, stand
Fries: salty, ketchup, crispy, potato
Fried chicken: bucket, crispy, drumstick, colonel
Burrito: wrapped, beans, foil, stuffed
Sushi: roll, chopsticks, raw, wasabi
Nachos: chips, cheese, stadium, jalapeno
Milkshake: straw, thick, blender, diner
Donut: glazed, hole, sprinkles, dozen
Sandwich: bread, deli, sub, lunchbox
Wings: buffalo, messy, bones, ranch
Ramen: noodles, broth, slurp, bowl
Pretzel: twisted, salty, knot, mustard
Corn dog: stick, fair, batter, dipped

# Breakfast | morning, early, hungry, plate, table
Pancakes: stack, syrup, flip, fluffy
Waffles: grid, iron, syrup, squares
Bacon: crispy, sizzle, strips, pig
Cereal: bowl, milk, box, crunchy
Toast: butter, pop, burnt, slice
Omelet: eggs, folded, fillings, pan
Bagel: hole, schmear, boiled, sesame
Oatmeal: porridge, mushy, oats, warm
Yogurt: cup, cultured, parfait, spoon
Sausage: links, patty, spicy, casing
Hash browns: shredded, potato, crispy, golden
Muffin: top, blueberry, tin, bakery
Coffee: mug, caffeine, beans, brew
Orange juice: pulp, squeezed, carton, vitamin
French toast: eggy, cinnamon, soaked, brioche
Granola: crunchy, oats, hiker, clusters

# Desserts | sweet, sugar, treat, yum, after
Ice cream: cone, scoop, melt, freezer
Brownie: fudgy, square, chocolate, pan
Cheesecake: creamy, crust, slice, rich
Cupcake: frosting, wrapper, birthday, sprinkles
Cookie: dough, jar, chip, crumbs
Apple pie: crust, slice, grandma, lattice
Pudding: cup, spoon, wobbly, skin
Gelatin: jiggly, mold, wobble, hospital
Tiramisu: coffee, Italian, layers, ladyfingers
Churro: cinnamon, fried, stick, ridges
Fudge: square, rich, dense, vacation
Macaron: French, pastel, sandwich, delicate
Sundae: cherry, toppings, drizzle, banana
Popsicle: stick, frozen, drip, summer
Cinnamon roll: swirl, icing, sticky, mall
Cotton candy: fluffy, carnival, pink, spun

# At the Zoo | wild, cage, furry, safari, exhibit
Lion: mane, roar, king, pride
Elephant: trunk, tusks, memory, peanuts
Giraffe: neck, tall, spots, leaves
Zebra: stripes, crossing, referee, herd
Monkey: banana, swing, mischief, tail
Penguin: tuxedo, waddle, ice, flightless
Hippo: river, yawn, hungry, heavy
Rhino: horn, charge, armor, grey
Tiger: stripes, orange, pounce, jungle
Gorilla: chest, silverback, mist, knuckles
Kangaroo: pouch, hop, joey, boxing
Panda: bamboo, China, monochrome, clumsy
Flamingo: pink, balance, lawn, shrimp
Crocodile: jaws, tears, swamp, snap
Polar bear: arctic, white, ice, cola
Koala: eucalyptus, sleepy, cuddly, Australia

# On the Farm | barn, muddy, hay, country, tractor
Cow: milk, moo, spots, udder
Pig: mud, oink, snout, curly
Chicken: eggs, coop, cluck, peck
Horse: saddle, gallop, mane, stable
Sheep: wool, counting, flock, baa
Goat: beard, horns, bleat, cheese
Duck: quack, pond, waddle, bill
Donkey: stubborn, bray, ears, cart
Turkey: gobble, Thanksgiving, wattle, feathers
Rooster: dawn, crow, comb, alarm
Llama: spit, Andes, fluffy, neck
Rabbit: carrot, hop, ears, hutch
Barn cat: mouser, whiskers, hayloft, purr
Sheepdog: herding, whistle, shaggy, loyal
Goose: honk, chase, golden, hiss
Bee: hive, honey, sting, buzz

# Under the Sea | wet, swim, deep, salty, fins
Shark: fin, jaws, teeth, cage
Dolphin: clever, flip, pod, clicks
Octopus: eight, ink, suckers, tentacles
Whale: blowhole, enormous, song, blubber
Jellyfish: sting, floaty, transparent, bloom
Crab: sideways, claws, shell, pinch
Lobster: claws, butter, red, bib
Seahorse: curly, tiny, dads, upright
Starfish: five, arms, regrow, rock
Sea turtle: shell, ancient, hatchlings, slow
Stingray: flat, barb, glide, wings
Clownfish: anemone, orange, stripes, lost
Squid: ink, calamari, giant, jet
Seal: clap, whiskers, bark, ball
Eel: electric, slippery, long, shock
Shrimp: cocktail, tiny, pink, curled

# Sports | ball, team, sweat, score, win
Soccer: goal, kick, cleats, offside
Basketball: hoop, dribble, dunk, court
Baseball: bat, diamond, innings, glove
Football: touchdown, helmet, quarterback, tailgate
Tennis: racket, serve, love, net
Golf: club, hole, caddie, green
Hockey: puck, ice, stick, fight
Boxing: ring, gloves, knockout, bell
Swimming: pool, laps, goggles, stroke
Volleyball: spike, net, beach, set
Bowling: pins, strike, lane, shoes
Surfing: wave, board, wipeout, wax
Skiing: slope, poles, lift, powder
Wrestling: mat, pin, singlet, takedown
Gymnastics: flip, beam, leotard, vault
Track: sprint, baton, lanes, hurdles

# Jobs | work, uniform, boss, paycheck, shift
Doctor: stethoscope, prescription, checkup, scrubs
Teacher: chalkboard, homework, apple, grades
Firefighter: hose, ladder, siren, pole
Chef: apron, knife, kitchen, whites
Pilot: cockpit, wings, captain, takeoff
Lawyer: court, objection, suit, briefcase
Plumber: pipes, wrench, leak, drain
Dentist: drill, floss, cavity, chair
Farmer: tractor, crops, overalls, dawn
Barber: clippers, pole, trim, fade
Mechanic: wrench, garage, oil, engine
Nurse: scrubs, shots, bedside, chart
Police officer: badge, siren, handcuffs, patrol
Lifeguard: whistle, tower, rescue, sunscreen
Librarian: shush, shelves, stamp, cardigan
Astronaut: helmet, orbit, launch, weightless

# Rooms | home, door, walls, tidy, inside
Kitchen: stove, cooking, counter, fridge
Bathroom: shower, mirror, tiles, flush
Bedroom: pillow, sleep, dresser, alarm
Garage: car, tools, door, oil
Attic: dusty, boxes, ladder, rafters
Basement: stairs, damp, furnace, storage
Living room: couch, television, rug, remote
Laundry room: washer, detergent, lint, folding
Closet: hangers, skeletons, shoes, coats
Porch: swing, steps, rocking, packages
Backyard: grill, fence, lawn, swingset
Pantry: cans, shelves, snacks, flour
Office: desk, printer, meetings, stapler
Hallway: corridor, narrow, doors, pictures
Dining room: table, chandelier, guests, china
Nursery: crib, lullaby, mobile, diapers

# Getting Around | travel, ride, fast, ticket, wheels
Car: keys, traffic, trunk, seatbelt
Bus: stop, route, yellow, driver
Train: tracks, whistle, station, conductor
Airplane: wings, runway, turbulence, window
Bicycle: pedals, chain, helmet, bell
Motorcycle: leather, roar, helmet, lean
Boat: anchor, dock, sail, wake
Helicopter: rotor, hover, chopper, news
Subway: underground, turnstile, crowded, map
Taxi: meter, yellow, hail, fare
Scooter: kick, handlebars, rental, zip
Skateboard: tricks, ramp, deck, ollie
Truck: haul, bed, diesel, horn
Hot air balloon: basket, drift, flame, festival
Submarine: periscope, dive, sonar, yellow
Rocket: launch, countdown, boosters, fuel

# Instruments | music, loud, band, practice, notes
Guitar: strings, pick, strum, campfire
Piano: keys, pedals, grand, lessons
Drums: sticks, beat, cymbals, loud
Violin: bow, fiddle, chin, strings
Trumpet: brass, valves, fanfare, jazz
Flute: silver, breath, sideways, whistle
Saxophone: jazz, reed, smooth, solo
Harp: angel, pluck, strings, heavenly
Banjo: twang, bluegrass, pluck, porch
Tuba: oompah, huge, brass, marching
Harmonica: pocket, blues, blow, train
Accordion: squeeze, polka, bellows, buttons
Cello: bow, deep, seated, strings
Ukulele: Hawaii, four, tiny, strum
Tambourine: shake, jingle, rattle, hippie
Bagpipes: kilt, Scotland, drone, wail

# Holidays | party, calendar, family, celebrate, yearly
Christmas: tree, stockings, carols, reindeer
Halloween: costume, candy, pumpkin, spooky
Thanksgiving: turkey, grateful, stuffing, parade
Easter: eggs, bunny, basket, pastel
Valentine's Day: hearts, roses, chocolates, cupid
New Year's Eve: countdown, midnight, resolution, confetti
Fourth of July: fireworks, flag, barbecue, sparklers
St. Patrick's Day: green, clover, parade, pinch
Mother's Day: brunch, flowers, card, mom
Father's Day: tie, grill, dad, mug
Birthday: candles, cake, wish, balloons
April Fools': prank, joke, gotcha, whoopee
Hanukkah: menorah, eight, dreidel, latkes
Mardi Gras: beads, masks, parade, purple
Labor Day: weekend, barbecue, September, sales
Groundhog Day: shadow, winter, burrow, repeat

# Weather | outside, forecast, sky, today, season
Rain: umbrella, puddles, drops, wet
Snow: flakes, shovel, white, sled
Thunderstorm: rumble, flash, loud, dark
Tornado: funnel, spin, siren, twister
Hurricane: eye, evacuate, coast, category
Fog: thick, headlights, misty, horn
Hail: pellets, dents, ice, golfball
Rainbow: colors, arc, gold, after
Heat wave: sweat, record, fan, scorching
Blizzard: whiteout, stranded, drifts, howling
Drizzle: light, mist, grey, sprinkle
Wind: gust, kite, howl, hair
Sunshine: rays, warm, bright, sunglasses
Frost: windshield, morning, crystals, scrape
Lightning: bolt, strike, flash, rod
Flood: sandbags, rising, boat, soaked

# Getting Dressed | wear, fabric, closet, size, outfit
T-shirt: cotton, logo, casual, sleeves
Jeans: denim, pockets, blue, ripped
Sneakers: laces, running, squeak, rubber
Hoodie: hood, cozy, drawstring, pouch
Socks: pair, missing, toes, stripes
Dress: twirl, zipper, gown, hem
Suit: tailor, formal, jacket, interview
Hat: brim, head, cap, tip
Scarf: wrap, neck, knitted, winter
Gloves: fingers, pair, warm, mittens
Sandals: toes, straps, summer, beach
Pajamas: bedtime, flannel, cozy, matching
Swimsuit: pool, trunks, wet, tan
Boots: laces, mud, leather, stomp
Tie: knot, neck, formal, clip
Belt: buckle, loops, waist, notch

# Superpowers | hero, cape, comic, amazing, secret
Flying: sky, soar, cape, birds
Invisibility: unseen, cloak, sneak, vanish
Super strength: lift, muscles, smash, mighty
Mind reading: thoughts, psychic, secrets, telepathy
Time travel: past, future, paradox, clock
Teleporting: blink, instant, anywhere, poof
X-ray vision: bones, walls, through, glasses
Super speed: blur, fast, lightning, dash
Shapeshifting: morph, disguise, anything, transform
Healing: wounds, recover, regenerate, scars
Freezing things: ice, cold, frost, breath
Talking to animals: pets, whisperer, squirrels, bark
Breathing underwater: gills, ocean, bubbles, dive
Fire: flames, burn, hot, torch
Telekinesis: float, mind, move, levitate
Stretching: elastic, rubber, reach, long

# Classic Games | play, rules, winner, turn, fun
Chess: checkmate, knight, board, grandmaster
Checkers: king, jump, red, diagonal
Poker: bluff, chips, flush, fold
Bingo: numbers, card, dauber, shout
Dominoes: dots, topple, tiles, chain
Darts: bullseye, pub, throw, board
Pool: cue, eight, chalk, pocket
Charades: mime, silent, acting, guess
Tic-tac-toe: grid, three, crosses, draw
Hide and seek: counting, closet, found, ready
Tag: chase, it, touch, run
Hopscotch: chalk, squares, hop, sidewalk
Dodgeball: duck, throw, gym, out
Tug of war: rope, pull, mud, teams
Musical chairs: stop, sit, scramble, fewer
Rock paper scissors: fist, shoot, hands, beats

# At the Beach | sunny, sand, summer, vacation, shore
Sandcastle: bucket, moat, towers, tide
Seagull: squawk, steal, fries, white
Sunscreen: lotion, rub, coconut, bottle
Surfboard: wax, wave, leash, fin
Towel: dry, lay, striped, shake
Umbrella: shade, pole, wind, stripes
Seashell: collect, ear, spiral, necklace
Lifeguard: whistle, tower, red, rescue
Wave: crash, surf, splash, roll
Flip-flops: slap, toes, thong, rubber
Cooler: ice, drinks, lid, heavy
Volleyball: net, spike, bump, teams
Pier: fishing, planks, long, pelican
Sunburn: red, peel, aloe, ouch
Boardwalk: planks, stroll, arcade, taffy
Tide pool: rocks, starfish, shallow, explore

# Camping | outdoors, woods, nature, trip, night
Tent: poles, zipper, stakes, pitch
Campfire: logs, crackle, smoke, circle
S'mores: graham, gooey, chocolate, sandwich
Sleeping bag: zip, cocoon, roll, warm
Flashlight: beam, batteries, dark, click
Mosquito: bite, buzz, itch, swat
Bear: growl, claws, food, run
Hiking boots: trail, laces, blisters, muddy
Canoe: paddle, lake, tip, portage
Marshmallow: roast, stick, puffy, burnt
Compass: north, needle, lost, direction
Lantern: glow, hang, lamp, moths
Backpack: straps, heavy, pockets, zipper
Fishing rod: reel, bait, cast, patience
Hammock: sway, trees, nap, hang
Ghost story: scary, whisper, flashlight, gasp

# Kitchen Gear | cooking, drawer, counter, handy, dinner
Blender: smoothie, whir, blades, pulse
Toaster: pop, slots, crumbs, golden
Microwave: beep, leftovers, popcorn, spin
Fridge: cold, magnets, leftovers, hum
Oven: bake, preheat, rack, hot
Spatula: flip, pancake, scrape, flat
Whisk: beat, eggs, wires, froth
Frying pan: sizzle, handle, skillet, greasy
Cutting board: chop, wood, knife, slice
Dishwasher: rinse, load, cycle, plates
Kettle: whistle, boil, steam, tea
Colander: drain, holes, pasta, rinse
Rolling pin: dough, flatten, flour, cartoon
Can opener: crank, lid, tin, twist
Oven mitt: hot, padded, grab, glove
Ladle: soup, scoop, deep, serve

# At the Movies | film, popcorn, screen, tickets, actor
Comedy: laugh, jokes, silly, funny
Horror: scream, blood, monster, nightmare
Romance: kiss, love, date, tears
Western: cowboy, saloon, duel, horse
Musical: singing, dance, Broadway, chorus
Sci-fi: aliens, spaceship, future, lasers
Documentary: true, narrator, facts, nature
Cartoon: animated, kids, drawn, talking
Superhero: cape, villain, powers, mask
Mystery: detective, clues, whodunit, twist
War: soldiers, battle, trenches, medals
Disaster: asteroid, earthquake, survive, tsunami
Fantasy: wizard, dragon, quest, sword
Heist: vault, crew, plan, getaway
Sports movie: underdog, coach, montage, championship
Silent film: piano, cards, mime, old

# Myths and Monsters | scary, legend, magic, story, creature
Dragon: fire, scales, hoard, knight
Unicorn: horn, rainbow, sparkle, pure
Mermaid: tail, siren, comb, shell
Vampire: fangs, garlic, coffin, bite
Werewolf: moon, howl, silver, fur
Zombie: brains, shuffle, undead, groan
Ghost: sheet, boo, haunt, chains
Fairy: wings, wand, dust, tooth
Giant: beanstalk, stomp, huge, footsteps
Bigfoot: footprint, blurry, forest, hairy
Genie: lamp, wishes, three, bottle
Troll: bridge, toll, ugly, club
Phoenix: ashes, reborn, flames, feathers
Kraken: tentacles, ship, depths, release
Leprechaun: gold, rainbow, green, shamrock
Mummy: bandages, tomb, curse, wrapped

# Body Parts | skin, bone, human, ouch, anatomy
Elbow: funny, bend, grease, macaroni
Knee: cap, scrape, bend, kneel
Nose: sniff, runny, pick, sneeze
Ear: wax, lobe, listen, ring
Thumb: hitchhike, up, opposable, suck
Shoulder: shrug, cry, pads, rub
Ankle: twist, sprain, bracelet, sock
Eyebrow: raise, pluck, arch, furrow
Tongue: taste, twister, lick, tied
Belly button: lint, innie, pierced, middle
Chin: beard, dimple, up, strap
Heel: Achilles, high, blister, click
Wrist: watch, flick, pulse, cuff
Neck: giraffe, stiff, tie, turtle
Toe: stub, nail, tip, piggy
Spine: back, chill, book, tingle

# Outer Space | stars, far, dark, cosmic, sky
Moon: crater, cheese, tides, phases
Sun: hot, bright, star, burn
Mars: red, rover, fourth, dusty
Saturn: rings, gas, sixth, hula
Black hole: gravity, sucked, nothing, escape
Comet: tail, icy, streak, rare
Astronaut: helmet, float, suit, walk
Rocket: launch, countdown, fuel, boosters
Alien: green, abduct, saucer, probe
Space station: orbit, dock, crew, modules
Meteor: shooting, wish, crash, streak
Galaxy: spiral, billions, milky, far
Telescope: lens, zoom, observatory, squint
Satellite: orbit, dish, signal, spy
Eclipse: shadow, glasses, rare, block
Jupiter: biggest, storm, spot, gas

# Hobbies | weekend, relax, practice, fun, free
Fishing: bait, patience, reel, lake
Gardening: weeds, soil, bloom, gloves
Knitting: yarn, needles, scarf, grandma
Painting: canvas, brush, easel, messy
Baking: oven, flour, rise, timer
Photography: lens, shutter, pose, focus
Hiking: trail, summit, boots, view
Yoga: mat, stretch, breathe, pose
Karaoke: microphone, lyrics, offkey, bar
Birdwatching: binoculars, feathers, quiet, checklist
Woodworking: sawdust, chisel, bench, splinter
Video games: controller, level, lives, couch
Chess: checkmate, pawn, clock, opening
Dancing: rhythm, partner, floor, spin
Reading: pages, bookmark, chapter, quiet
Pottery: clay, wheel, kiln, glaze

# Around Town | street, building, errand, local, downtown
Library: quiet, shelves, card, overdue
Bank: vault, teller, deposit, loan
Post office: stamps, packages, line, mailbox
Gas station: pump, fill, snacks, receipt
Hospital: emergency, beds, visiting, gown
Gym: weights, treadmill, sweat, membership
Movie theater: popcorn, previews, dark, tickets
Supermarket: aisles, cart, checkout, coupons
Laundromat: quarters, spin, folding, waiting
Car wash: suds, brushes, wax, vacuum
Pharmacy: prescription, pills, counter, refill
Bakery: bread, smell, dozen, early
Fire station: pole, trucks, siren, dalmatian
Playground: swings, slide, kids, mulch
Museum: exhibits, quiet, statues, tour
Airport: gate, security, luggage, delay

# Creepy Crawlies | tiny, legs, garden, eek, bug
Ant: colony, picnic, march, hill
Bee: honey, sting, hive, buzz
Butterfly: wings, cocoon, flutter, net
Spider: web, eight, silk, dangle
Mosquito: bite, itch, whine, swat
Ladybug: spots, red, lucky, dome
Grasshopper: jump, chirp, green, legs
Fly: swatter, buzz, annoying, wall
Caterpillar: hungry, fuzzy, inch, cocoon
Firefly: glow, jar, blink, dusk
Cockroach: scatter, survive, kitchen, gross
Dragonfly: pond, hover, shimmer, darting
Wasp: sting, nest, angry, paper
Moth: lamp, sweater, dusty, night
Cricket: chirp, night, violin, silence
Snail: shell, slime, slow, trail

# Drinks | thirsty, glass, sip, cold, pour
Water: tap, clear, bottle, hydrate
Milk: carton, cow, cereal, mustache
Coffee: beans, mug, morning, jitters
Tea: bag, steep, kettle, leaves
Lemonade: stand, sour, pitcher, summer
Soda: fizz, can, burp, sugar
Smoothie: blender, fruit, thick, straw
Hot chocolate: marshmallows, cocoa, winter, mug
Orange juice: pulp, breakfast, squeezed, carton
Milkshake: thick, straw, diner, cherry
Iced tea: sweet, lemon, porch, pitcher
Energy drink: jolt, can, wired, gamer
Root beer: float, foam, barrel, frosty
Coconut water: tropical, shell, beach, trendy
Apple cider: orchard, autumn, mulled, press
Sparkling water: bubbles, fizz, plain, fancy

# At the Fair | rides, crowd, tickets, lights, summer
Roller coaster: loop, scream, drop, tracks
Ferris wheel: top, slow, view, gondola
Bumper cars: crash, sparks, steer, jolt
Carousel: horses, circle, music, pole
Haunted house: scream, dark, ghosts, cobwebs
Funnel cake: powdered, fried, sugar, tangled
Ring toss: bottles, throw, rigged, prize
Water slide: splash, tube, slippery, stairs
Log ride: splash, flume, drop, soaked
Fun house: mirrors, wobbly, maze, clown
Dunk tank: target, splash, principal, ball
Petting zoo: goats, feed, pellets, sanitizer
Cotton candy: pink, fluffy, sticky, spun
Photo booth: strip, props, curtain, squeeze
Go-karts: helmet, laps, steering, fumes
Fortune teller: crystal, palm, future, cards

# Storybook | tale, once, book, bedtime, classic
Cinderella: slipper, midnight, pumpkin, stepsisters
Snow White: apple, mirror, seven, fairest
Pinocchio: nose, puppet, lies, strings
Peter Pan: shadow, never, flying, pirate
Robin Hood: arrows, forest, steal, merry
Sherlock Holmes: pipe, detective, clues, elementary
Dracula: fangs, castle, cape, bat
Frankenstein: bolts, lightning, stitched, alive
Alice: rabbit, tea, wonderland, shrink
Rapunzel: hair, tower, braid, climb
Red Riding Hood: wolf, basket, grandma, cloak
Goldilocks: porridge, bears, chairs, blonde
Aladdin: lamp, carpet, genie, wishes
Humpty Dumpty: wall, egg, fall, horses
Three Little Pigs: straw, huff, bricks, wolf
Jack and the Beanstalk: giant, beans, cow, climb
`;

const AFTER_DARK = `
# First Date Disasters | awkward, dinner, yikes, cringe, never
Shows up late: waiting, watch, traffic, excuse
Talks about the ex: baggage, comparison, history, obsessed
On the phone all night: scrolling, texting, ignored, screen
Forgot the wallet: pay, oops, pockets, bill
Brings their mom: chaperone, parent, approval, mother
Chews loudly: smacking, mouth, noise, open
Rude to the waiter: snap, tip, service, embarrassing
Too much cologne: smell, cloud, choking, strong
Proposes: ring, knee, soon, forever
Cries: tears, tissues, sobbing, mascara
Falls asleep: snore, boring, yawn, nap
Orders for you: controlling, menu, salad, choice
Only talks crypto: coins, investing, blockchain, lecture
Splits it to the cent: calculator, cheap, receipt, exact
Brings a friend: wingman, third, crowd, buddy
Leaves early: bathroom, escape, emergency, vanished

# The Morning After | headache, rough, never, bed, ugh
Greasy breakfast: bacon, diner, eggs, soak
Coffee: mug, strong, black, caffeine
Cold shower: freezing, shock, awake, shiver
Hair of the dog: another, drink, again, bar
Sports drink: electrolytes, blue, bottle, hydrate
Pizza: cold, leftover, slice, box
Sleeping all day: curtains, noon, blanket, pillow
Painkillers: aspirin, pills, two, swallow
Sunglasses: bright, hide, dark, indoors
Swearing off drinking: promise, again, lies, vow
Pickle juice: brine, jar, sour, weird
Bloody Mary: tomato, celery, spicy, brunch
Ginger ale: fizzy, stomach, sip, settle
Fresh air: walk, window, breathe, outside
Tacos: truck, greasy, salsa, three
Regret: texts, why, shame, memories

# At the Bar | drink, cheers, bartender, tab, round
Margarita: salt, lime, tequila, frozen
Martini: olive, shaken, spy, dry
Mojito: mint, rum, muddled, Cuba
Old fashioned: bitters, orange, whiskey, classic
Beer: foam, pint, hops, tap
Red wine: cork, stain, grapes, glass
Champagne: bubbles, toast, pop, flute
Whiskey: neat, barrel, burn, rocks
Tequila shot: lime, salt, wince, regret
Sangria: fruit, pitcher, Spain, punch
Piña colada: coconut, pineapple, rain, umbrella
Mimosa: brunch, orange, bubbly, bottomless
Gin and tonic: juniper, lime, fizz, British
Espresso martini: coffee, awake, foam, beans
Hard seltzer: can, fizzy, summer, light
Bloody Mary: tomato, celery, brunch, spicy

# Reasons to Leave the Party | excuse, goodbye, sorry, door, tired
Early morning: alarm, work, meeting, sunrise
The babysitter: kids, clock, paying, curfew
A headache: pounding, aspirin, lights, migraine
The dog: walk, lonely, whining, kennel
Drinks ran out: empty, dry, cooler, store
The ex showed up: awkward, hide, history, avoid
Phone is dying: battery, charger, percent, red
Work emergency: boss, email, urgent, call
Ate something bad: stomach, bathroom, shrimp, queasy
Too tired: yawn, bed, couch, long
My ride is leaving: carpool, driver, keys, lift
The music: loud, playlist, awful, bass
Left the oven on: fire, forgot, home, burning
Don't know anyone: strangers, corner, alone, wallflower
The game is on: score, kickoff, television, playoffs
Irish goodbye: vanish, silent, sneak, unannounced

# Bad Ideas at 2 a.m. | late, drunk, regret, oops, morning
Texting your ex: phone, miss, send, typos
Karaoke: microphone, ballad, offkey, duet
Online shopping: cart, packages, checkout, impulse
Fast food run: drivethru, nuggets, greasy, bag
Getting a tattoo: ink, needle, permanent, parlor
Skinny dipping: pool, clothes, cold, moonlight
Calling the boss: voicemail, raise, fired, honest
Dancing on a table: climb, wobble, spotlight, fall
Cutting your own hair: scissors, bangs, mirror, uneven
Arm wrestling: elbow, grip, table, strong
Posting a selfie: delete, filter, likes, caption
Buying a round: card, everyone, tab, generous
Climbing a fence: trespass, ripped, over, stuck
Singing in the street: neighbors, loud, serenade, chorus
Starting a podcast: microphone, opinions, episode, friends
Booking a flight: tickets, spontaneous, passport, nonrefundable

# Vegas | casino, desert, lights, luck, weekend
Slot machine: lever, cherries, jackpot, coins
Blackjack: twentyone, dealer, hit, bust
Impersonator: jumpsuit, king, sideburns, lookalike
Wedding chapel: vows, quick, rings, annulment
Buffet: plates, endless, crab, seconds
Pool party: cabana, swimsuit, daytime, splash
Magic show: rabbit, vanish, tigers, wand
Roulette: wheel, red, spin, ball
Limo: stretch, driver, tinted, sunroof
The Strip: boulevard, neon, walking, fountains
Showgirl: feathers, sequins, kick, headdress
Poker: bluff, chips, fold, tournament
All-nighter: sunrise, awake, dawn, coffee
Lost wallet: missing, panic, cards, cab
Bachelor party: groom, friends, last, matching
High roller: suite, whale, comped, stacks
`;

const MAX_WORD = 22, MAX_TITLE = 28, WORDS = 16;
const oneWord = s => /^[\p{L}\p{N}'’-]+$/u.test(s);

function parse(block, rating, startId) {
  const out = [];
  let card = null;
  const close = () => {
    if (!card) return;
    if (card.words.length !== WORDS) throw new Error('Card "' + card.title + '" has ' + card.words.length + ' words, not ' + WORDS);
    if (new Set(card.words.map(w => w.toLowerCase())).size !== WORDS) throw new Error('Card "' + card.title + '" repeats a word');
    out.push(card);
  };
  for (const raw of block.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line[0] === '#') {
      close();
      const parts = line.slice(1).split('|').map(s => s.trim());
      const vague = (parts[1] || '').split(',').map(s => s.trim()).filter(Boolean);
      if (!parts[0] || parts[0].length > MAX_TITLE) throw new Error('Bad card title: ' + line);
      if (vague.length < 4 || !vague.every(oneWord)) throw new Error('Card "' + parts[0] + '" needs four or more one-word vague clues');
      card = { id: startId + out.length, title: parts[0], rating, vague, words: [], clues: [] };
      continue;
    }
    const at = line.indexOf(':');
    if (!card || at < 1) throw new Error('Bad card line: ' + line);
    const word = line.slice(0, at).trim(), clues = line.slice(at + 1).split(',').map(s => s.trim()).filter(Boolean);
    if (word.length > MAX_WORD) throw new Error('Word too long: ' + word);
    if (clues.length < 3 || !clues.every(oneWord)) throw new Error('"' + word + '" needs three or more one-word clues');
    card.words.push(word); card.clues.push(clues);
  }
  close();
  return out;
}

const family = parse(FAMILY, 'family', 1);
const afterDark = parse(AFTER_DARK, 'dark', 1001);
const ALL = family.concat(afterDark);
const BY_ID = new Map(ALL.map(c => [c.id, c]));
{
  const seen = new Set();
  for (const c of ALL) { const k = c.title.toLowerCase(); if (seen.has(k)) throw new Error('Duplicate card: ' + c.title); seen.add(k); }
}

module.exports = { ALL, BY_ID, family, afterDark, MAX_WORD, WORDS };
