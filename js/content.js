// All the text and photos for machines, news and customer quotes live here.

// Machine ranges, in the order they appear on the home page. Each id is also its web address: #/machines/<id>
const MACHINES = [
{id:'blow-moulding',name:'Blow moulding machines',maker:'Magic MP, Italy',img:'images/blow-moulding.jpg',line:'For bottles, containers and hollow plastic parts.',intro:'Machines that turn polymer into bottles, containers and hollow parts, including all-electric models that run without hydraulic oil.',models:[
 {n:'Extrusion blow moulding',t:'For hollow parts in polyethylene, polypropylene, PVC and other polymers, in continuous or intermittent versions.'},
 {n:'Injection blow moulding',t:'An accurate injection moulded neck, typically for small medical and single serve bottles.'},
 {n:'Injection stretch blow moulding',t:'For the production of high quality containers.'},
 {n:'MEA-T40 all-electric accumulator head',t:'400 kN clamping force, 6 litre head and 90 mm extruder.'}]},
{id:'blown-film',name:'Blown film lines',maker:'Macchi, Italy',img:'images/blown-film.jpg',line:'Three to nine layer lines for shrink, flexible and barrier film.',intro:'Blown film extrusion lines from a manufacturer that has specialised in them since 1961.',models:[
 {n:'POD Flex',t:'Five or seven extruders for thinner, stronger polyolefin film, including collation shrink and flexible packaging.'},
 {n:'Coex Flex 3 layer',t:'Compact three layer platforms with capacities from 100 to 1,000 kg an hour.'},
 {n:'Coex Flex 5, 7 and 9 layer',t:'Barrier film systems, including double and triple barrier structures.'},
 {n:'BO Series winders',t:'Winding designed to protect film quality before printing or converting.'}]},
{id:'bag-making',name:'Bag making machines',maker:'Amutec, part of In.Pack, Italy',img:'images/bag-making.jpg',line:'For carrier bags, refuse sacks, garment bags and more.',intro:'Machines for bottom seal, side seal, star seal and shaped bags, working in line with an extruder or reel to reel.',models:[
 {n:'TS 1600',t:'Runs in line with extruders for bottom seal, side seal and shaped garment bags.'},
 {n:'TS-RA 2000',t:'Reel to reel with automatic non-stop changeover.'},
 {n:'TSA-SHO 1040',t:'Refuse sacks and two or three lane shopping bags, with an automatic coreless winder.'}]},
{id:'packing-palletising',name:'Packing and palletising',maker:'Magic Besana, Italy',img:'images/palletising.jpg',line:'Bagging, tray packing and palletising for bottles.',intro:'Equipment that takes bottles and containers from the moulding machine to the finished pallet.',models:[
 {n:'Easy bagging machine',t:'Bags a full quota of bottles in a sealed polythene tube and conveys it to the pallet.'},
 {n:'MPack 1000, 2000 and 3000',t:'Tray packing with a Cartesian robot, with no, one or two outgoing palletising stations.'},
 {n:'Double line depalletiser',t:'Feeds filling lines at 2 x 10,000 bottles an hour.'},
 {n:'Also available',t:'Tray formers, island robots and stretch hooders.'}]},
{id:'flexo-sleeves',name:'Flexo printing sleeves',maker:'Tamburini, Italy',img:'images/flexo-sleeves.jpg',line:'Plate mounting, seamless, bridge and anilox sleeves.',intro:'Sleeves that let you prepare the next print job while the current one is still running.',models:[
 {n:'GTSleeve HQ Speed',t:'Light, robust plate mounting sleeve in all diameters and lengths.'},
 {n:'GTBig Sleeve',t:'Lengths up to 3,150 mm and diameters up to 590 mm.'},
 {n:'EleFlex and EasyBlock',t:'Seamless photopolymer sleeves, and joined sleeves for print widths over 1,650 mm.'},
 {n:'GTBridge and GTAnilox',t:'Bridge sleeves in aluminium or resin, and light anilox sleeves for ceramic coating.'}]},
{id:'adapters-mandrels',name:'Adapters and mandrels',maker:'Inometa, Germany',img:'images/inometa-mandrels.jpg',line:'Carbon fibre bridge adapters for fast print job changes.',intro:'Lightweight carbon fibre adapters for quick job changes and high production speeds.',models:[
 {n:'INObridge CP',t:'Pneumatic bridge adapters for printing at up to 800 m a minute.'},
 {n:'INObridge CH',t:'Hydraulic bridge adapters suitable for machines from all manufacturers.'},
 {n:'INOpin and INOlock',t:'Registration between mandrel and adapter, with a replaceable part to limit downtime.'}]},
{id:'sleeve-storage',name:'Sleeve storage',maker:'NB Equipment, Bristol',img:'images/sleeve-storage.jpg',line:'Our own space-saving racking, from 200 sleeves up.',intro:'Our own sliding rack system. It is quick to install, and you can add to it as your sleeve stock grows.',models:[
 {n:'Basic unit',t:'Holds 200 sleeves in a frame 4 m long, 3 m wide and 3.5 m high.'},
 {n:'Expanded systems',t:'Layouts for 400, 600, 800 and 1,000 sleeves.'},
 {n:'Bespoke designs',t:'Two storey, enclosed and load bearing mezzanine systems for difficult spaces.'}]},
{id:'washing-solvent-recovery',name:'Washing and solvent recovery',maker:'IRAC, Italy',img:'images/solvent-recovery.jpg',line:'Parts washing, distillation and waste compaction.',intro:'Equipment that cleans print parts and recovers used solvent, so you buy and dispose of less.',models:[
 {n:'GLM manual washing cabin',t:'For anilox rollers, plates, trays and pails.'},
 {n:'AV solvent and water reclaimer',t:'Distillation with a removable tank, with ATEX options for Zone 1 and Zone 2.'},
 {n:'MAV automatic recovery plant',t:'Automatic solvent recovery with active and passive safety devices.'},
 {n:'CVP pail crusher',t:'Reduces used cans to a fraction of their original volume.'}]}
];

// "What do you need to do?" buttons in the opening panel: label, then the id of the matching machine range
const NEEDS = [['Make bottles','blow-moulding'],['Make film','blown-film'],['Make bags','bag-making'],['Pack and palletise','packing-palletising'],['Print packaging','flexo-sleeves'],['Clean print parts','washing-solvent-recovery']];

// News stories, newest first. The home page shows the first four. Each id is also its web address: #/news/<id>
const NEWS = [
{id:'magic-mp-uk-order',title:'Magic MP partnership yields another UK order',img:'images/magic-mp-order.jpg',short:'A second order this year for extrusion blow moulding machinery.',sum:'Another order for extrusion blow moulding machinery, following the placement of a Magic machine earlier this year.',body:['NB Equipment is delighted to announce another successful order for Magic MP extrusion blow moulding machinery, following the placement of a Magic machine earlier this year.','This latest order highlights the continued trust our customers place in both NB Equipment and Magic MP, recognising the quality, reliability and performance of machinery manufactured in Italy and supported throughout the UK and Ireland.','Discussions are already underway for additional machinery opportunities in the UK and Ireland. We would like to thank our customers and our partners at Magic MP for their continued confidence and support.']},
{id:'in-pack-bag-machines',title:'Two new bag making machines ordered with In.Pack',img:'images/in-pack-line.jpg',short:'A UK customer has ordered two machines, and a third is under discussion.',body:['NB Equipment is proud to announce the order of two new bag making machines for a UK customer in partnership with In.Pack.','The order reflects the customer’s continued trust in the quality of our machinery and the strength of the partnership. Discussions are already underway regarding a potential third machine next year.','We thank our customer for their confidence and look forward to continuing this successful relationship.']},
{id:'inometa-inoid-app',title:'Inometa launches the INOid app',img:'images/inometa-mandrels.jpg',short:'Scan a QR code or RFID tag to see a component’s documents.',body:['INOid, the latest app from Inometa, streamlines product information management for businesses of any size.','It gives instant access to relevant documents, with easy scanning of QR codes or RFID tags. Product and machine-specific services can be booked through the app.','Products without a pre-installed INOid can be upgraded easily.']},
{id:'magic-mea-t40',title:'All-electric accumulator head machine from Magic',img:'images/magic-mea-t40.jpg',short:'The MEA-T40 has a 6 litre head and 400 kN of clamping force.',body:['Magic MP has introduced the MEA-T40, an all-electric accumulator head machine with a patented clamping unit and head. It has a clamping force of 400 kN, a 6 litre head and a 90 mm extruder.','Magic reports 53% lower energy consumption and 52% lower maintenance costs from its patented all-electric technology. The machine is oil free, and very quiet because it has no hydraulic pumps.']},
{id:'tungate-sleeve-storage',title:'Bespoke sleeve storage for Tungate',img:'images/sleeve-storage.jpg',short:'Storage for more than 200 sleeves in the tightest of spaces.',body:['Tungate were preparing to install a new eight colour flexographic press from Bobst. With space at a premium, we were tasked to design a unit to store more than 200 sleeves in the tightest of spaces.','We achieved this with three frames, each able to house 70 sleeves. The design allows up to two additional frames in the future as their sleeve inventory grows.']},
{id:'macchi-uk-presence',title:'Macchi keeps its strong UK presence',img:'images/macchi-film-die.jpg',short:'A new collaboration with NB Equipment for the UK market.',body:['Macchi has announced a technical and commercial collaboration for the UK market with NB Equipment.','NB Equipment was founded in 2001 by Neil Bacon and his wife Kim, using 25 years of experience within the industry to bring top technological products to printers and converters in the UK flexible packaging market. Son Chris now works alongside them.']}
];

// Customer quotes
const QUOTES = [
{id:'coda',logo:'images/customer-coda.png',co:'Coda Plastics',text:'From the minute it was installed, it has performed faultlessly, we have been able to win business from our efficiency and excellent quality.',who:'Nick Tate',role:'Joint MD, Coda Plastics, on a full electric blow moulding machine bought in 2014'},
{id:'ktc',logo:'images/customer-ktc.png',co:'KTC Edibles',text:'What has also impressed is their after-sales support … They’re here for the long game.',who:'Keith Whitelaw',role:'Operations Manager, KTC Liverpool'},
{id:'berry',logo:'images/customer-berry.png',co:'Berry Global',text:'You will be in the company of good people, who will do everything they can to ensure your requirements and expectations are, not only, exceeded but will also be there for you long after the job is done.',who:'Vincent Newport',role:'Engineering Manager, Berry Global Rushden'},
{id:'werit',logo:'images/customer-werit.png',co:'Werit',text:'He always fights for his customers and pushes the suppliers to deliver the best and in time.',who:'Sunny Prakash',role:'Managing Director UK, Werit, on working with Neil'},
{id:'tungate',logo:'images/customer-tungate.png',co:'Tungate',text:'We had the storage system up and in a usable safe operation within a day, very easy to assemble and most certainly easy to use.',who:'Duncan White',role:'Operations Director, Tungate'},
{id:'bk',logo:'images/customer-bischof-klein.png',co:'Bischof and Klein',text:'No task is too big for them to go that extra mile to help their customers.',who:'Stephen King',role:'Print and Conversion Manager, Bischof and Klein (UK)'}
];
