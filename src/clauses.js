// The wording the writer uses. Every sentence of a draft comes from this file or from the person who asks for it.
// No lawyer has checked this wording yet. The clauses marked `pack` started from the owner's clause pack (drafting-blocks.json).
//
// In the text: {A} and {B} are the two sides, {price} is a fact, {@pay} is the number of the clause "pay".
// Rules for writing here: "must" for a duty, "may" for a choice, one duty per sentence, always say who does it,
// a number or a date instead of a vague word, and say what happens when a duty is missed.

// Facts a contract can need. `blank` is what the draft shows while the fact is unknown. `usual` is a choice the writer may make by itself:
// it is always shown as a choice. Names, prices, dates, places and the state never get a `usual`, so they are never made up.
const DRAFT_FIELDS = {
  work: { type: 'text', blank: 'describe the work', q: 'What exactly will be done?', why: 'Most fights are about what was included. Name each thing that will be handed over.' },
  item: { type: 'text', blank: 'describe what is sold', q: 'What exactly is being sold?', why: 'Give the make, model, year, serial number and how many.' },
  gear: { type: 'text', blank: 'describe the equipment, with serial number', q: 'What equipment is rented?', why: 'The serial number and its condition settle most arguments when it comes back.' },
  products: { type: 'text', blank: 'list the products', q: 'Which products is this about?', why: 'New products are only covered when the contract says so.' },
  thing: { type: 'text', blank: 'describe the work that may be used', q: 'What may be used (photo, song, software, brand)?', why: 'Only what is named here may be used.' },
  uses: { type: 'text', blank: 'describe the allowed uses', q: 'What may it be used for?', why: 'Anything not listed is not allowed.' },
  address: { type: 'text', blank: 'full address of the home', q: 'What is the address of the home?', why: 'Add the unit number, and any parking or storage that is included.' },
  territory: { type: 'text', blank: 'area', q: 'In which area?', why: 'Name states, counties or postal codes, not "the region".' },
  purpose: { type: 'text', blank: 'why the information is shared', q: 'Why is the information being shared?', why: 'It may only be used for this reason, so this sentence sets the limit.' },
  job: { type: 'text', blank: 'job title', q: 'What is the job?', why: 'The title and main tasks show what can be asked of the employee.' },
  project: { type: 'text', blank: 'describe the project', q: 'What will you do together?', why: 'It shows where the shared work begins and ends.' },
  place: { type: 'text', blank: 'delivery address', q: 'Where is it delivered or picked up?', why: 'The risk moves from one side to the other at this place.' },
  security: { type: 'text', blank: 'describe the property that backs the loan', q: 'What property backs the loan?', why: 'This property can be lost if the loan is not repaid.' },
  utilities: { type: 'text', blank: 'list the bills the landlord pays', q: 'Which bills does the landlord pay?', why: 'Water, power, gas, internet and trash are often forgotten.' },
  price: { type: 'money', blank: 'price', q: 'What is the total price?', why: 'One clear amount, or a clear way to work it out.' },
  rate: { type: 'money', blank: 'price per hour', q: 'What is the price per hour?', why: 'Say what counts as an hour.' },
  rent: { type: 'money', blank: 'rent', q: 'How much is the rent?', why: 'And how often it is paid.' },
  amount: { type: 'money', blank: 'amount of the loan', q: 'How much is lent?', why: 'Only what is really handed over.' },
  pay: { type: 'money', blank: 'pay', q: 'What is the pay?', why: 'Per hour or per year, before taxes.' },
  deposit: { type: 'money', blank: 'deposit', q: 'How much is the deposit?', why: 'And when it goes back.' },
  upfront: { type: 'share', blank: 'amount paid first', q: 'How much is paid before the start?', why: 'It protects the side that starts first.' },
  installment: { type: 'money', blank: 'amount of each payment', q: 'How much is each payment?', why: 'A schedule shows when someone is late.' },
  budget: { type: 'money', blank: 'limit for expenses', q: 'How much may be spent on expenses without asking?', why: 'Above this, a yes in writing is needed.' },
  minimum: { type: 'text', blank: 'minimum purchase', q: 'How much must be bought at least, and in what period?', why: 'It decides whether the area stays exclusive.' },
  insured: { type: 'money', blank: 'amount of insurance', q: 'How much insurance?', why: 'Ask an insurance agent what is usual for this work.' },
  capmoney: { type: 'money', blank: 'most either side can owe', q: 'What is the most either side can owe?', why: 'Without a limit one mistake can cost more than the deal.' },
  latefee: { type: 'money', blank: 'late fee', q: 'What is the late fee?', why: 'It has to be a fair estimate of the harm. Many states limit it.' },
  buyout: { type: 'money', blank: 'price to buy the equipment', q: 'For how much can it be bought at the end?', why: 'Fix it now, because later there is no reason to be fair.' },
  interest: { type: 'pct', blank: 'interest rate', q: 'What is the interest per year? Write 0 for none.', why: 'States set a maximum. For larger family loans without interest the tax office can have questions.' },
  commission: { type: 'pct', blank: 'commission', q: 'What percentage of each sale?', why: 'Say what it is a percentage of.' },
  split: { type: 'split', blank: 'share of each side', q: 'How is the profit split?', why: 'Agree before there is money to split.', usual: '50/50' },
  start: { type: 'date', blank: 'start date', q: 'When does it start?', why: 'Many deadlines count from this day.' },
  end: { type: 'date', blank: 'end date', q: 'When does it end?', why: 'So nobody is tied longer than planned.' },
  due: { type: 'date', blank: 'date the work must be finished', q: 'When must the work be finished?', why: 'Without a date, "late" means nothing.' },
  deliver: { type: 'date', blank: 'delivery date', q: 'When is it delivered or picked up?', why: 'Without a date, "late" means nothing.' },
  firstpay: { type: 'date', blank: 'date of the first payment', q: 'When is the first payment?', why: 'The other payments count from here.' },
  repay: { type: 'date', blank: 'date everything must be repaid', q: 'When must everything be repaid?', why: 'A loan without an end date is hard to claim back.' },
  state: { type: 'state', blank: 'state', q: 'Which state\u2019s law applies?', why: 'Usually the state where the work, the home or the goods are.' },
  term: { type: 'span', blank: 'length', q: 'How long does it last?', why: 'So nobody is tied longer than planned.' },
  paydays: { type: 'days', blank: 'days to pay', q: 'How many days are there to pay an invoice?', why: 'Shorter is better for the side that is paid.' },
  notice: { type: 'days', blank: 'days of notice', q: 'How many days of notice to end it?', why: 'Long enough for both sides to make other plans.' },
  cure: { type: 'days', blank: 'days to fix a problem', q: 'How many days to fix a broken promise?', why: 'It stops a small mistake from ending the deal.' },
  grace: { type: 'days', blank: 'days before a payment counts as late', q: 'How many days late before a fee is due?', why: 'It covers a weekend or a slow bank.', usual: 5 },
  checkdays: { type: 'days', blank: 'days to check', q: 'How many days to check what was delivered?', why: 'After this it counts as accepted, so it must be enough to test it.' },
  lead: { type: 'days', blank: 'days to deliver an order', q: 'How many days to deliver an order?', why: 'It lets the buyer plan and shows when an order is late.', usual: 30 },
  entry: { type: 'hours', blank: 'hours', q: 'How many hours\u2019 notice before the landlord comes in?', why: 'Some states require more.', usual: 48 },
  refund: { type: 'days', blank: 'days to return the deposit', q: 'How many days to return the deposit?', why: 'States set a maximum. The draft follows the shorter one.', usual: 14 },
  secret: { type: 'span', blank: 'years', q: 'How long must it stay secret?', why: 'Two to five years is common.' , usual: '3 years' },
  warranty: { type: 'span', blank: 'length of the warranty', q: 'How long is the warranty?', why: 'It is the time in which faults are fixed for free.' },
  bantime: { type: 'span', blank: 'how long', q: 'How long may they not compete?', why: 'Courts refuse bans that are longer than needed.', usual: '6 months' },
  banarea: { type: 'text', blank: 'area of the ban', q: 'In which area may they not compete?', why: 'Courts refuse bans that are wider than needed.' },
  revisions: { type: 'count', blank: 'number of rounds', q: 'How many rounds of changes are included?', why: 'It keeps a fixed price from turning into endless work.', usual: 2 },
  hours: { type: 'text', blank: 'hours per week', q: 'How many hours a week?', why: 'It shows when extra hours begin.' },
  leave: { type: 'text', blank: 'days off', q: 'How many paid days off a year?', why: 'Some states and cities set a minimum for sick days.' },
  dueday: { type: 'ordinal', blank: 'day', q: 'On which day of the month is the rent due?', why: 'Late starts to count from here.', usual: 1 },
  people: { type: 'text', blank: 'names of everyone who will live there', q: 'Who else will live there?', why: 'Others then need a yes from the landlord.' },
};

// Every clause: `title`, `say` (why it is there, in plain words), `find` (how people ask for it), `text`.
// `full` means it is left out of a short contract. `ask` means it is only added when someone asks for it.
const CLAUSES = {
  // ---------- what the deal is ----------
  work: { title: 'The work', say: 'Says exactly what is included, so nobody can later claim it was more or less.', text: c => [
    [`{A} must do the following work for {B} (the "Work"): {work}.`, c.has('start') && '{A} must start on {start}.', c.has('due') && '{A} must finish the Work by {due}.'],
    [`This is the whole scope of the Work. Anything else is extra. {A} does not have to do extra work, and {B} does not have to pay for it, unless both agree on it and its price in writing first.`],
    c.has('due') && [`If {A} sees that the Work will be late, {A} must tell {B} within 2 days and give a new date. If the Work is more than 14 days late and {B} did not cause the delay, {B} may terminate this Agreement and get back money paid for work that was not delivered.`],
  ] },
  help: { title: 'What the client provides', say: 'Protects the side doing the work when the other side is the reason for a delay.', text: c => [
    [`{B} must give {A} the information, access and decisions the Work needs within 5 days after {A} asks for them.`, c.has('due') && `If {B} takes longer, the finish date moves by the same number of days.`],
  ] },
  accept: { title: 'Checking the work', say: 'Gives a fair time to check, and a fixed way to have mistakes put right.', find: /\b(?:acceptance|check(?:ing)? the work|revisions?|rounds? of (?:changes|edits|revisions))\b/i, text: c => [
    [`{B} has {checkdays} days after the Work is delivered to check it and to tell {A} in writing what does not match this Agreement. {A} must correct that at no extra cost within 14 days.`, c.opt('creative') && `The price also includes {revisions} rounds of changes that {B} asks for as a matter of taste. More rounds are extra work.`],
  ] },
  goods: { title: 'What is sold', say: 'Names the goods and the promise that the seller may really sell them.', text: c => [
    [`{A} sells to {B}, and {B} buys from {A}, the following (the "Goods"): {item}. Quantity: ${c.many2 ? '{quantity}' : 'one'}.`, c.vehicle && 'Vehicle identification number (VIN): {serial}. Mileage: {mileage}.'],
    [`{A} promises that {A} owns the Goods, may sell them, and that nobody else has a claim or an unpaid loan on them.`],
  ] },
  secrets: { title: 'What is confidential', say: 'Draws the line between what must stay secret and what does not.', text: c => [
    ['"Confidential Information" means information that is not public and that ', c.opt('mutual') ? 'one party gives the other' : '{A} gives {B}', ' for the Purpose, if it is marked confidential or if a reasonable person would understand that it is. It can be spoken, written or shown.'].join(''),
    ['Confidential Information does not include information that (a) is or becomes public without a breach of this Agreement, (b) the receiving side already knew, (c) the receiving side properly got from someone else, or (d) the receiving side developed independently without using it.'],
  ] },
  purpose: { title: 'Why it is shared', say: 'The information may only be used for this one reason.', text: c => [
    [c.opt('mutual') ? 'The parties want to share information with each other for this reason (the "Purpose"): {purpose}.' : '{A} wants to share information with {B} for this reason (the "Purpose"): {purpose}.'],
  ] },
  keep: { title: 'Keeping it secret', say: 'The heart of the agreement: what the receiving side must and must not do.', text: c => [
    [`${c.who} must use Confidential Information only for the Purpose, must protect it with at least the care it uses for its own secrets, and must not show it to anyone else except as this Agreement allows.`],
    [`${c.who} may share Confidential Information with its own employees, lawyers, accountants and advisers who need it for the Purpose and who must also keep it secret. ${c.who} is responsible if one of them breaks this Agreement.`],
    [`If ${c.who2} learns that Confidential Information was lost or shown to someone without permission, it must tell the other party in writing within 3 days.`],
  ] },
  compelled: { title: 'When the law requires disclosure', say: 'Nobody should have to choose between this agreement and the law.', text: c => [
    [`${c.who} may disclose Confidential Information when a law or a court order requires it. ${c.who} must first tell the other party, if the law allows that, and must disclose only what is required.`],
    [`Nothing in this Agreement stops anyone from reporting a possible crime or a breach of the law to a government agency or to a lawyer, or from using any right to do so that the law protects.`],
  ] },
  giveback: { title: 'Giving it back', say: 'So copies do not stay around after the talks are over.', text: c => [
    [`Within 10 days after the other party asks in writing, ${c.who2} must return or destroy the Confidential Information and confirm in writing that this was done. It may keep one copy if a law requires it, and ordinary computer backups until they are deleted. These copies must stay secret.`],
  ] },
  howlong: { title: 'How long this lasts', say: 'Secrecy needs an end date, except for real trade secrets.', text: c => [
    [`This Agreement starts when both parties have signed it and covers what is shared in the next ${c.has('term') ? '{term}' : '12 months'}. Either party may stop sharing at any time by written notice.`],
    [`The duty to keep each piece of information secret lasts for {secret} after it was shared. For a trade secret it lasts as long as the information stays a trade secret.`],
  ] },
  noright: { title: 'No other rights', say: 'Sharing an idea is not selling it, and talking is not a deal.', text: c => [
    [`Each party keeps the ownership of its own information. This Agreement gives no license to use it for anything but the Purpose, and nobody has to make a further deal because of it.`],
  ] },
  order: { title: 'Urgent court orders', say: 'Money does not repair a leaked secret, so a court may be asked to stop it.', full: true, text: c => [
    ['Money may not be enough to repair a leak. Either party may therefore ask a court for an urgent order to stop a breach of this Agreement, without giving up any other right.'],
  ] },
  loan: { title: 'The loan', say: 'Says how much is lent and what it costs.', text: c => [
    [`{A} lends {B} {amount} (the "Loan")${c.has('start') ? ' on {start}' : ' on the day both parties have signed this Agreement'}.`, c.zero('interest') ? 'The Loan carries no interest.' : 'The Loan carries interest of {interest} per year on the amount {B} still owes, counted from the day {B} receives the money. The interest is not added to the Loan to earn more interest.'],
    !c.zero('interest') && ['{B} never has to pay more interest than the law allows. If this Agreement would lead to more, the rate is lowered to the legal maximum and anything paid above it reduces the Loan.'],
  ] },
  repay: { title: 'Paying it back', say: 'A clear schedule shows both sides when a payment is late.', text: c => [
    [c.has('installment') ? `{B} must repay the Loan in ${c.perWord} installments of {installment}${c.has('count') ? ', {count} in total' : ''}. The first payment is due on {firstpay}, and the others on the same day of each following ${c.perNoun}.${c.has('repay') ? ' Everything that is still owed is due on {repay}.' : ' The last payment is whatever is still owed.'}` : `{B} must repay the whole Loan${c.zero('interest') ? '' : ' with the interest'} in one payment by {repay}.`, 'Each payment first covers interest that is due and then reduces the Loan.'],
    ['{B} may repay all or part of the Loan early at any time, without a fee.'],
    ['{A} must give {B} a written receipt for each cash payment, and a written confirmation when the Loan is fully repaid.'],
  ] },
  loanlate: { title: 'Late payments', say: 'Gives a warning and time to pay before the whole loan falls due.', text: c => [
    [c.given('latefee') && 'If a payment is more than {grace} days late, {B} must pay a late fee of {latefee}, or the most the law allows if that is less. The fee is charged once for each late payment.', 'After {A} tells {B} in writing that a payment is late, {B} has a grace period of {cure} days to pay it. Only after that may {A} ask for the whole unpaid Loan.'],
    ['If {B} cannot pay on time, {B} must tell {A} before the due date. The parties may agree on a new schedule in writing.'],
  ] },
  collateral: { title: 'Property that backs the loan', say: 'The lender can turn to this property if the loan is not repaid.', ask: true, find: /\b(?:collateral|secured (?:by|with|against)|backed by|pledge\w*)\b/i, text: c => [
    [`To secure the Loan, {B} gives {A} a security interest in this property only: {security}. {B} must keep it in good condition and must not sell it before the Loan is repaid.`],
    ['{A} may take and sell the property only after the steps for a late payment in {@loanlate}, and only in the way the law allows. Any money left after the Loan and the costs are paid belongs to {B}. When the Loan is repaid, {A} must release the property within 10 days.'],
  ] },
  home: { title: 'The home', say: 'Names the home and who may live there.', text: c => [
    [`{A} rents to {B} the home at {address} (the "Home"). {B} may use the Home only as a private home.`, c.given('people') ? 'These people may live there with {B}: {people}. Others need written consent from {A}, which must not be refused without a good reason.' : 'Other adults may move in only with written consent from {A}, which must not be refused without a good reason. Guests may stay up to 14 days in a row.'],
    ['Before {B} moves in, both parties must walk through the Home together and write down its condition, with photos. Both keep a copy.'],
  ] },
  stay: { title: 'How long the lease lasts', say: 'Sets the first and last day, and what happens after that.', text: c => [
    [c.opt('monthly') ? 'The lease starts on {start} and continues from month to month. Either party may terminate it with at least {notice} days\u2019 written notice, or longer if the law requires it.' : 'The lease starts on {start} and ' + (c.has('term') && !c.has('end') ? 'lasts for {term}' : 'ends on {end}') + '. It does not renew by itself. If both parties want {B} to stay longer, they must agree on it in writing.'],
  ] },
  rent: { title: 'Rent', say: 'How much, when, and what a late payment costs.', text: c => [
    [`{B} must pay {A} rent of {rent} per month, due on the {dueday} day of each month. For a part of a month the rent is counted by the day.`, '{A} must give a receipt when {B} asks for one.'],
    [c.given('latefee') ? 'If the rent is more than {grace} days late, {B} must pay a late fee of {latefee}, or the most the law allows if that is less.' : 'If the rent is more than {grace} days late, {A} may ask for the costs the delay really caused, but not for a fixed late fee.', !c.opt('monthly') && 'The rent stays the same until the lease ends.', c.opt('monthly') && '{A} may change the rent only with 60 days\u2019 written notice.'],
  ] },
  deposit: { title: 'Security deposit', say: 'Says what the deposit is for and when it goes back.', text: c => [
    [`{B} must pay a security deposit of {deposit} before moving in. {A} may use it only for unpaid rent and for damage beyond normal wear.`],
    ['{A} must return the deposit within {refund} days after {B} moves out, or sooner if the law requires it. If {A} keeps a part of it, {A} must send a written list of each repair and its cost within the same time.'],
  ] },
  bills: { title: 'Bills', say: 'Who pays for water, power and the rest.', find: /\butilit(?:y|ies)\b/i, text: c => [
    [c.given('utilities') ? '{A} pays for these utilities: {utilities}. {B} pays for all other utilities.' : '{B} pays for the utilities {B} uses in the Home. {A} pays the property taxes and the insurance of the building.'],
  ] },
  upkeep: { title: 'Repairs', say: 'The landlord keeps the home fit to live in. The tenant treats it with care.', text: c => [
    ['{A} must keep the Home safe and fit to live in, and must keep the roof, walls, plumbing, heating, electricity and the supplied appliances in working order. After {B} reports a problem, {A} must begin urgent repairs within 24 hours and other repairs within 14 days.'],
    ['{B} must keep the Home clean, report problems promptly, and pay for damage that {B} or guests cause beyond normal wear. {B} must not make changes to the building without written consent from {A}.'],
  ] },
  visit: { title: 'When the landlord may enter', say: 'Protects privacy. In an emergency nobody has to wait.', text: c => [
    ['{A} may enter the Home to repair, inspect or show it, at a reasonable time of day and after at least {entry} hours\u2019 written notice, or longer if the law requires it. In an emergency, such as fire or a burst pipe, {A} may enter without notice.'],
  ] },
  pets: { title: 'Pets', say: 'Says it clearly, because this is a common fight.', ask: true, find: /\b(?:pets?|dogs?|cats?|animals?)\b/i, text: c => [
    [c.opt('nopets') ? '{B} may not keep pets in the Home without written consent from {A}. This does not apply to service or assistance animals that the law protects.' : '{B} may keep pets in the Home. {B} must pay for damage they cause and must keep them from disturbing neighbors.'],
  ] },
  smoking: { title: 'Smoking', say: 'A simple house rule, written down.', ask: true, find: /\bsmok\w+\b/i, text: c => [['Nobody may smoke inside the Home.']] },
  sublet: { title: 'Subletting', say: 'The landlord knows who lives there, and the tenant is not locked in.', full: true, find: /\bsub-?let\w*|sublease\b/i, text: c => [
    ['{B} may sublet the Home or pass on this lease only with written consent from {A}, which must not be refused without a good reason.'],
  ] },
  leasend: { title: 'Ending the lease early', say: 'Gives both sides a way out, with a warning first.', text: c => [
    ['If one party breaks an important promise in this lease, the other party may tell it so in writing. If the problem is not fixed within {cure} days, or a longer time the law requires, the other party may terminate the lease. {A} may remove {B} only through the courts.'],
    !c.opt('monthly') && ['{B} may leave early with {notice} days\u2019 written notice. {B} then owes the rent until a new tenant starts to pay, but for no more than 2 months after leaving. {A} must make a real effort to find a new tenant.'],
    ['If the Home can no longer be lived in and {B} did not cause this, {B} may terminate the lease at once and owes no rent from that day.'],
  ] },
  rental: { title: 'The equipment', say: 'Names the equipment and how long it is rented.', text: c => [
    [`{A} rents to {B} the following (the "Equipment"): {gear}. Serial number: {gearno}. The rental starts on {start} and ${c.has('term') && !c.has('end') ? 'lasts {term}' : 'ends on {end}'}. {A} stays the owner.`],
    ['{A} must hand over the Equipment clean, safe and in working order. Both parties must write down its condition, with photos, when it is handed over and when it comes back.'],
  ] },
  rentpay: { title: 'Rent for the equipment', say: 'How much, and when.', text: c => [
    [`{B} must pay {A} {rent} per ${c.rentPer}. ${c.rentPer === 'month' ? 'The first payment is due when {B} receives the Equipment, and the others on the same day of each month.' : 'Payment is due when {B} receives the Equipment.'}`],
    c.given('deposit') && ['{B} must also pay a deposit of {deposit}. {A} must return it within 7 days after the Equipment comes back, less the cost of damage beyond normal wear.'],
  ] },
  rentcare: { title: 'Use, repairs and damage', say: 'Who pays when it breaks. No rent for something that does not work.', text: c => [
    ['{B} must use the Equipment with care, only for its normal use, and must not lend it to others or change it.'],
    ['{A} must repair faults and defects that {B} did not cause. {B} owes no rent for the days on which the Equipment does not work for that reason. If {A} does not repair or replace it within {cure} days after notice, {B} may terminate this Agreement and get back rent paid for the time after that.'],
    ['{B} must insure the Equipment or pay for its loss from its own money. {B} must pay the repair cost, or the present value if repair is not possible, when the Equipment is lost, stolen or damaged while {B} has it. {B} does not pay for normal wear or for faults that were already there.'],
  ] },
  rentend: { title: 'Returning it', say: 'What happens on the last day, and what it costs to send it back.', text: c => [
    [`At the end of the rental term {B} must return the Equipment to {A} in the condition it was in, apart from normal wear. For the return, {B} pays the shipping costs. For each day it is late, {B} must pay the rent for one day.`, 'This rental does not renew by itself.'],
    c.given('buyout') && ['{B} may instead buy the Equipment at the end for {buyout}, by telling {A} in writing before the last day.'],
  ] },
  allow: { title: 'What may be used, and how', say: 'Permission covers only what is written here.', text: c => [
    [`{A} owns the following (the "Licensed Work"): {thing}. {A} gives {B} ${c.opt('exclusive') ? 'an exclusive' : 'a non-exclusive'} license to use it for: {uses}.`, c.has('territory') && 'The license applies in {territory}.', c.opt('exclusive') && '{A} must not give anyone else permission for the same use while this Agreement lasts.'],
    ['{B} may not sell, pass on or change the Licensed Work, or let others use it, without written consent from {A}. {A} keeps the ownership and every right that is not given here.', c.opt('credit') && '{B} must name {A} as the author wherever the Licensed Work is shown.'],
    ['{A} promises that {A} owns the Licensed Work or may license it, and that this does not infringe the rights of anyone else.'],
  ] },
  licfee: { title: 'The price', say: 'What the permission costs, and when it is paid.', text: c => [
    [c.zero('price') ? 'The license is free of charge (royalty-free).' : c.given('commission') ? '{B} must pay {A} a royalty of {commission} of the money {B} receives from using the Licensed Work. {B} must send a statement and pay within 30 days after the end of each quarter.' : '{B} must pay {A} {price} within {paydays} days after both parties have signed this Agreement.'],
    c.given('commission') && ['{B} must keep records of these sales for 3 years. {A} may have them checked once a year, with 14 days\u2019 written notice and at its own cost.'],
  ] },
  // ---------- buying to resell ----------
  appoint: { title: 'The right to sell', say: 'Says where the distributor may sell, and whether others may too.', text: c => [
    [`{A} appoints {B} as its ${c.opt('exclusive') ? 'exclusive' : 'non-exclusive'} distributor of these products (the "Products") in this area (the "Territory"). Products: {products}. Territory: {territory}.`],
    c.opt('exclusive') && ['{A} must not sell the Products in the Territory itself or through others while {B} is exclusive.', c.given('minimum') ? '{B} stays exclusive as long as it buys at least {minimum}. If it falls short, {A} may make the appointment non-exclusive with 30 days\u2019 written notice. This is the only remedy of {A} for the shortfall.' : ''],
    !c.opt('exclusive') && c.given('minimum') && ['{B} must buy at least {minimum}. If it falls short, {A} may terminate this Agreement with 30 days\u2019 written notice. This is the only remedy of {A} for the shortfall.'],
    ['{B} buys and resells in its own name and sets its own prices. {B} is not an agent or employee of {A}.', 'A new version of a Product, or one that replaces it, is included.'],
  ] },
  supply: { title: 'What is supplied', say: 'Says what may be ordered, and that the prices are the agreed ones.', text: c => [
    ['{A} must supply, and {B} may order, these products (the "Products"): {products}. {B} buys them for its own use and not to resell them.', c.given('minimum') ? '{B} must buy at least {minimum}. If it falls short, {A} may terminate this Agreement with 30 days\u2019 written notice. This is the only remedy of {A} for the shortfall.' : '{B} does not have to buy a minimum amount.', c.opt('exclusive') && '{B} must buy the Products only from {A}, as long as {A} can deliver them on time.'],
    ['If {A} stops making a Product or cannot deliver it, {A} must tell {B} at least 60 days before, or at once if it did not know earlier. {B} may then buy a substitute elsewhere.'],
  ] },
  orders: { title: 'Orders and delivery', say: 'When an order counts, how fast it comes, and who carries the risk on the way.', text: c => [
    ['{B} orders by written purchase order. {A} must accept or refuse an order in writing within 5 days, and may refuse it only for a good reason, such as unpaid invoices or missing stock. {A} must deliver accepted orders within {lead} days (the lead time).', 'If a delivery is more than 14 days late, {B} may cancel the order and get back what it paid for it.'],
    ['Ownership and risk of loss pass to {B} when the Products are unloaded at the address in the order.', 'Printed terms on an order, invoice or website do not change this Agreement.'],
  ] },
  prices: { title: 'Prices and payment', say: 'Prices stay stable, and there is a clear date to pay.', text: c => [
    [`{B} pays the prices in Exhibit A.`, c.given('price') && 'The price is {price}.', '{A} may raise prices once a year by no more than {raise}, with 60 days\u2019 written notice. Orders accepted before the change keep the old price.'],
    ['{B} must pay each correct invoice within {paydays} days after receiving it. If {B} disputes a part of an invoice, it must say why in writing before the due date and pay the rest on time.'],
  ] },
  stockend: { title: 'Unsold stock at the end', say: 'Without this the distributor can be left with stock it may no longer sell.', text: c => [
    ['When this Agreement ends, {B} may sell its remaining stock for 90 days. If {B} asks within that time, {A} must buy back unopened Products that can still be sold, at the price {B} paid. If {A} terminated because {B} broke this Agreement, {A} may deduct 10% for handling.'],
  ] },
  brand: { title: 'Use of the brand', say: 'The distributor may use the name to sell, but does not own it.', full: true, text: c => [
    ['{A} allows {B} to use its product names and logos to sell the Products in the Territory while this Agreement lasts. {A} keeps the ownership. {B} must follow reasonable written instructions about their look.'],
  ] },
  medical: { title: 'Rules for medical products', say: 'Covers approvals, recalls, complaints and tracing, which ordinary supply contracts forget.', text: c => [
    ['{A} must hold and maintain every government approval, clearance and registration that the Products need, and must make them under a quality system that meets the law. {A} must show proof when {B} asks.'],
    ['{A} decides on a recall and pays for it, including shipping, refunds and the reasonable costs of {B}, except to the extent that {B} caused the recall. {B} must help'  + (c.kind === 'supply' ? ' and must stop using the recalled Products at once.' : ' and must tell its customers within 2 business days after {A} asks.') + ''],
    ['Each party must tell the other within 2 business days about any complaint, malfunction or injury connected with a Product. {A} investigates it and makes the reports to the government that the law requires of a manufacturer.'],
    [c.kind === 'supply' ? '{A} must mark the lot or serial number on each delivery and keep records of what went to {B} for as long as the law requires and for at least 5 years.' : '{B} must keep records that show which lot or serial number went to which customer, for as long as the law requires and for at least 5 years.', c.kind !== 'supply' && '{B} must promote the Products only for their approved uses and only with statements that {A} approved in writing.'],
    ['Both parties must follow the health care laws on kickbacks, discounts and payments to health care providers. Any discount must be shown on the invoice. If either party will see patient information, the parties must first sign a separate HIPAA agreement.'],
  ] },
  consign: { title: 'Goods on consignment', say: 'The shop shows and sells the goods, but the owner stays the owner until then.', text: c => [
    ['{A} gives {B} these goods to sell (the "Goods"): {item}. The parties must sign a list of the Goods with a price for each. New goods are added only when they are approved by {B} in writing.'],
    [`{A} stays the owner of the Goods until a customer pays for them. {B} must display them${c.has('place') ? ' at {place}' : ''} and must not sell below the listed price without written consent from {A}.`],
  ] },
  consignpay: { title: 'Dividing the money', say: 'What the shop keeps, and when the owner is paid.', text: c => [
    ['{B} keeps a commission of {commission} of the price of each sale. {B} must pay {A} the rest within {paydays} days after the end of the month of the sale, with a list of what was sold. If {B} pays late, {B} has a grace period of {cure} days after written notice to pay. Only after that may {A} terminate this Agreement for that reason.'],
  ] },
  consignrisk: { title: 'Loss, damage and unsold goods', say: 'The side that has the goods looks after them. Unsold goods go back.', text: c => [
    ['{B} is responsible for Goods that are lost, stolen or damaged while {B} has them, and must pay {A} what {A} would have received from a sale. {B} is not responsible for defective Goods or normal wear.'],
    ['{B} may return Goods at any time with 7 days\u2019 notice. After termination of this Agreement {B} must return the unsold Goods within 14 days. {A} pays for the return.'],
  ] },
  agent: { title: 'The job of the representative', say: 'Says what may be sold, where, and who has the last word on each order.', text: c => [
    [`{A} appoints {B} as its ${c.opt('exclusive') ? 'exclusive' : 'non-exclusive'} sales representative for these products or services: {products}. Area: {territory}.`],
    ['{B} finds customers and sends their orders to {A}. {A} may accept or refuse an order and must do so within 10 days. {B} may not sign contracts for {A} or promise anything about the products that {A} did not approve in writing.'],
  ] },
  commission: { title: 'Commission', say: 'What is earned, when it is paid, and what happens to deals in progress at the end.', text: c => [
    ['{A} must pay {B} a commission of {commission} of the net price of each order that {B} brings in and {A} accepts. Net price means the price without tax, shipping and returns.', c.opt('exclusive') && '{B} also earns it on orders from the area that come in without its help.'],
    ['The commission is earned when the customer pays. {A} must pay it by the 15th day of the next month, with a list of the orders.', '{A} must also pay it on orders placed within 90 days after this Agreement ends, if {B} brought the customer.'],
    ['{B} pays its own costs unless {A} agreed to pay them in writing.'],
  ] },
  job: { title: 'The job', say: 'The title, the main tasks, the hours and the first day.', text: c => [
    [`{A} hires {B} as {job}, starting on {start}. The working hours are {hours}.`, c.has('place') && 'The place of work is {place}.', c.has('end') && 'The job ends on {end} without further notice.'],
  ] },
  wages: { title: 'Pay', say: 'How much, how often, and what happens with extra hours.', text: c => [
    [`{A} must pay {B} {pay} per ${c.payPer}, before taxes, at least twice a month. {A} must withhold and pay the taxes the law requires.`, 'Hours beyond 40 in a week are paid as overtime when the law requires it.', '{A} must repay reasonable work expenses within 30 days after {B} shows the receipts.'],
  ] },
  timeoff: { title: 'Time off and benefits', say: 'Paid days off, so there is no guessing later.', text: c => [
    ['{B} gets this paid time off each year: {leave}. {B} also gets all sick leave and other leave that the law requires.', 'Other benefits count only if they are written here or in a plan {A} gave to {B}.'],
  ] },
  jobend: { title: 'Ending the job', say: 'Both sides get a warning, unless something serious happened.', text: c => [
    ['Either party may end the job by giving {notice} days\u2019 written notice of termination. {A} may pay the normal wages for that time instead. {A} may end the job at once for a serious reason, such as theft or violence, and must state the reason in writing.', 'Apart from this notice, the job is at will: it has no fixed length and neither party needs a reason to end it.'],
    ['{A} must pay all earned wages by the date the law sets. {B} must return company property on the last day.'],
  ] },
  together: { title: 'What the parties do together', say: 'Shows where the shared project begins and ends, and who brings what.', text: c => [
    ['The parties will work together on this project (the "Project"): {project}. Each party must bring what is listed for it in Exhibit A, in money, work or property.'],
    ['Neither party may sign contracts, borrow money or make promises for the other. Decisions that cost more than $500 or change the Project need a yes from both in writing.'],
  ] },
  profit: { title: 'Sharing costs and profits', say: 'Settles how money is divided while everyone is still on good terms.', text: c => [
    ['The parties share the profit and the agreed costs of the Project like this: {split} ({A}/{B}). Profit means the money the Project brings in after its agreed costs are paid.', 'The parties must keep one record of all money in and out, open to both, and settle up within 15 days after the end of each month.'],
  ] },
  leaving: { title: 'Leaving the project', say: 'A fair way out before there is a fight.', text: c => [
    ['Either party may leave the Project by giving {notice} days\u2019 written notice of termination. The leaving party gets its share of the profit up to that day and stays responsible for its share of the costs agreed before then. The other party may continue the Project alone.', 'If one party is in breach of this Agreement in an important way and does not fix it within {cure} days after being told in writing, the other may terminate it at once.'],
  ] },
  own: { title: 'Who owns what is created', say: 'Without this, a client who pays may still not own the result.', find: /\b(?:ownership|own(?:s|ed)? the|copyright|intellectual property|IP|work product)\b/i, text: c => c.kind === 'employment' ? [
    ['{A} owns what {B} creates as part of the job and with the time or tools of {A}, and {B} assigns it to {A}. {B} keeps the ownership of what {B} created before, or creates in free time without the tools or secrets of {A}, unless the law says otherwise.'],
  ] : c.kind === 'partner' ? [
    ['Each party keeps what it owned before. What the parties create together for the Project belongs to both. Each needs written consent from the other to sell or license it.'],
  ] : [
    [`Each party keeps what it owned before this Agreement. ${c.opt('keepown') ? '{A} keeps the ownership of the Work. When {B} has paid in full, {B} receives a permanent, non-exclusive license to use the finished Work.' : 'When {B} has paid in full, {A} assigns to {B} the ownership (copyright) of the finished Work.'} Until then {B} may use it only to check it.`],
    [`{A} keeps its general tools and know-how. {B} may use any that are built into the finished Work, permanently and at no extra cost.`, c.favors('A') >= 0 && '{A} may show the finished Work as an example of its work, unless {B} asks in writing to keep it private.'],
  ] },
  // ---------- money ----------
  fee: { title: 'Price and payment', say: 'How much, when, and what happens when an invoice is late.', text: c => [
    [c.has('rate') ? '{B} must pay {A} {rate} per hour for the Work. {A} must keep a record of the hours and show it with each invoice.' : `{B} must pay {A} ${c.price} for the Work.`,
      c.has('parts') && !c.has('upfront') && `The price is paid in {parts} equal parts${c.part}: the first before the Work starts, the last after the Work is delivered, and any others at equal steps in between.`,
      c.has('upfront') && (c.rest ? '{B} must pay {upfront} before the Work starts, and the rest ({rest}) after the Work is delivered.' : '{B} must pay {upfront} before the Work starts. This counts toward the price.'),
      c.has('upfront') && 'If {A} does not do the Work, {A} must refund this first payment within 7 days.',
      c.has('rate') && c.given('price') && 'The total must not go above {price} without written consent from {B}.'],
    [`${c.has('upfront') ? 'After the first payment, {B}' : '{B}'} must pay each correct invoice within {paydays} days after receiving it. If {B} disputes a part of it,` + ' {B} must say why in writing before the due date and pay the rest on time.', c.given('latefee') ? 'If a payment is late, {B} must pay a late fee of {latefee}, or the most the law allows if that is less.' : !c.opt('nolate') && 'Late amounts carry interest of 1% per month, or the most the law allows if that is less.', c.favors('A') >= 0 && 'If a payment is more than 14 days late, {A} may pause the Work until it is paid.'],
    ['The price includes all costs of {A}.', c.given('budget') ? '{B} must repay reasonable expenses up to {budget} in total, with receipts. More needs written consent first.' : '{B} pays for expenses only if {B} agreed to them in writing first.'],
  ] },
  buyprice: { title: 'Price', say: 'How much, and when it is paid.', text: c => [
    [`The price is {price}. ${c.has('upfront') ? (c.rest ? '{B} must pay {upfront} when both parties have signed, and the rest ({rest}) when {B} receives the Goods.' : '{B} must pay {upfront} when both parties have signed, and the rest when {B} receives the Goods.') : c.given('paydays') ? '{B} must pay it within {paydays} days after receiving the Goods.' : '{B} must pay it when {B} receives the Goods.'}`],
  ] },
  handover: { title: 'Delivery and risk', say: 'Says where and when, and who carries the loss if something happens on the way.', text: c => [
    [`${c.opt('pickup') ? '{B} must pick up the Goods from {A} on {deliver}.' : '{A} must deliver the Goods by {deliver} to this place: {place}.'} Ownership and risk of loss pass to {B} when {B} has received the Goods and paid for them.`, c.vehicle && '{A} must also hand over the signed title, all keys and the papers needed to register it.'],
    [c.opt('pickup') ? 'If {A} does not have the Goods ready within 10 days after that date, {B} may cancel and must get back everything {B} paid within 7 days.' : 'If the Goods are more than 10 days late, {B} may cancel and must get back everything {B} paid within 7 days.'],
  ] },
  inspect: { title: 'Checking the goods', say: 'Gives the buyer a fair time to find problems.', text: c => [
    [c.opt('asis') ? '{B} may inspect the Goods, and have an expert inspect them, before paying. {B} may refuse them if they are not as described here.' : '{B} has {checkdays} days after delivery to inspect the Goods. {B} may refuse Goods that do not match this Agreement by telling {A} in writing what is wrong. {A} must then replace them within 14 days or return the money.'],
  ] },
  warrant: { title: 'Condition and warranty', say: 'What the seller promises about the condition, and what happens if it is not true.', find: /\bwarrant(?:y|ies)\b|\bas[- ]is\b/i, text: c => c.opt('asis') ? [
    ['{A} sells the Goods "as is": {A} gives no warranty about their condition, and {B} accepts the faults they have. This does not cover faults that {A} knew about and did not tell {B}.'],
    ['{A} has told {B} about these known faults: {faults}.'],
  ] : [
    ['{A} promises that for {warranty} after delivery the Goods will match their description and be free of defects in materials and workmanship. {A} must repair or replace defective Goods at its own cost, including shipping. If this is not done within 30 days after notice, {B} may return them for a full refund.', 'The warranty does not cover normal wear or damage that {B} caused.'],
  ] },
  latepay: { title: 'Late payment', say: 'A small cost for paying late.', full: true, text: c => [['Late amounts carry interest of 1% per month, or the most the law allows if that is less.']] },
  // ---------- shared protection ----------
  independent: { title: 'Independent contractor', say: 'Taxes and insurance are different for employees. This says which one it is, but how the work is really done counts too.', text: c => [
    ['{A} works as an independent contractor and not as an employee of {B}. {A} decides how the work is done and pays its own taxes and insurance.', c.kind !== 'agency' && '{A} may have others help but stays responsible for their work.'],
  ] },
  agentstatus: { title: 'Independent representative', say: 'Taxes and insurance are different for employees. This says which one it is, but how the work is really done counts too.', text: c => [
    ['{B} works as an independent contractor and not as an employee of {A}. {B} decides how and when it works and pays its own taxes and insurance.'],
  ] },
  quality: { title: 'Quality of the work', say: 'A promise about how the work is done, with a way to have it put right.', text: c => [
    [`{A} must do the Work with the care and skill that are usual in the trade, and must follow the law${c.opt('creative') ? '. {A} promises that the Work is its own and does not copy the work of others' : ''}. If {B} reports a mistake within ${c.has('warranty') ? '{warranty}' : '30 days'} after delivery, {A} must correct it at no cost.`],
  ] },
  confidential: { title: 'Confidentiality', pack: 'confidentiality', say: 'Both sides learn things about each other that should stay private.', full: true, find: /\b(?:confidential\w*|secrecy|secrets?|private|NDA|non-?disclosure)\b/i, text: c => [
    ['Each party must keep the private business information it gets from the other confidential, use it only for this Agreement, and share it only with people who need it and must also protect it. This does not cover information that is public, was already known, was developed independently, or came properly from someone else.', 'If the law requires disclosure, the party must first tell the other where the law allows it.'],
    ['These duties last for {secret} after this Agreement ends, and for trade secrets as long as they stay secret. At the end each party must return or destroy the information if the other asks.'],
  ] },
  exclusive2: { title: 'Limits on competing', say: 'Stops one side from competing for a while. Courts look at these closely, and some states do not allow them.', ask: true, find: /\b(?:non-?compet\w*|not (?:to )?compete|compet(?:e|ing) with|work(?:ing)? for (?:(?:my|our|any|a|other|direct) )*competit\w+)\b/i, text: c => [
    [`While this Agreement lasts and for {bantime} after it ends, ${c.banned} may not do the same kind of business in competition with ${c.protects} in this area: {banarea}. This protects the customers and the confidential information of ${c.protects}, and it applies only as far as the law allows.`, `It does not apply if ${c.protects} terminates this Agreement without a reason or does not pay what it owes.`],
  ] },
  nopoach: { title: 'Not taking customers or staff', say: 'Narrower than a ban on competing, so it is easier to defend.', ask: true, find: /\b(?:non-?solicit\w*|not (?:to )?solicit|poach\w*|steal(?:ing)? (?:my |our )?(?:clients|customers|staff|employees))\b/i, text: c => [
    [`While this Agreement lasts and for 12 months after it ends, ${c.banned} may not use what it learned through this Agreement to win away customers or employees of ${c.protects}. General advertising is allowed.`],
  ] },
  insurance: { title: 'Insurance', say: 'Makes sure there is money when something serious goes wrong.', full: true, ask: true, find: /\binsur(?:ance|ed|e)\b/i, text: c => [
    [`${c.insurer} must have liability insurance${c.medical ? ', including product liability insurance,' : ''} of at least {insured} for each event while this Agreement lasts, and must show proof when the other party asks.`],
  ] },
  indemnity: { title: 'Claims by other people', pack: 'indemnity', say: 'If an outsider makes a claim, the side that caused it pays.', full: true, find: /\b(?:indemni\w+|hold harmless|lawsuits? (?:by|from) others)\b/i, text: c => [
    ['Each party must indemnify the other: it must defend the other against claims by outsiders, and pay the resulting damages and reasonable legal costs, to the extent that its own negligence, deliberate wrongdoing or breach of this Agreement caused the claim.', /^(?:distribution|supply)$/.test(c.kind) && '{A} must also do so for claims that a Product is defective or infringes the rights of others, unless {B} changed it.'],
    ['The protected party must tell the other promptly, let it lead the defense, and help. A settlement that admits fault for the protected party or puts duties on it needs its written consent.'],
  ] },
  cap: { title: 'Limit on what each side can owe', pack: 'cap', say: 'Keeps one mistake from costing far more than the deal is worth. It counts for both sides.', find: /\b(?:cap (?:on )?(?:my |the |our )?liability|limit(?:ed|ation)?s? (?:on|of|to) (?:my |the |our )?liability|liability (?:cap|limit)|limit my liability|liability)\b/i, text: c => [
    [`The total liability of each party under this Agreement is limited to ${c.given('capmoney') ? '{capmoney}' : 'the total amount paid and payable under it' + (/^(?:distribution|supply|agency)$/.test(c.kind) ? ' in the 12 months before the claim' : '')}. Neither party is liable for indirect losses that the parties could not have foreseen when they signed.`],
    [`These limits do not apply to ${c.list(['amounts owed for work or goods delivered', 'injury to people', 'fraud', 'deliberate wrongdoing', c.on('confidential') && 'breach of confidentiality under {@confidential}', c.on('indemnity') && 'claims by outsiders under {@indemnity} (indemnity)'])}.`],
  ] },
  force: { title: 'Events nobody controls', pack: 'force_majeure', say: 'Excuses a party for a while when something like a storm stops it. It never excuses paying for what was delivered.', full: true, find: /\b(?:force majeure|acts? of god|hurricanes?|pandemic|natural disasters?)\b/i, text: c => [
    ['A party is excused as long as an event beyond its control, which it could not reasonably prevent or work around, stops it from doing its part. It must tell the other within 5 days and try to limit the effect. It must still pay for what it already received. If the event lasts more than 60 days, either party may terminate this Agreement.'],
  ] },
  length: { title: 'How long it lasts', pack: 'term_renewal', say: 'A clear start and end, and no surprise renewal.', find: /\b(?:auto(?:matic(?:ally)?)?[- ]?renew\w*|renewal|renews?)\b/i, text: c => [
    [`This Agreement starts ${c.has('start') ? 'on {start}' : 'when both parties have signed it'} and ${c.has('end') ? 'ends on {end}' : 'lasts for {term}'}.`, c.opt('renew') ? 'It then renews for 12 months at a time, unless either party says no in writing at least 30 days before the current term ends. {A} must send {B} a reminder between 60 and 45 days before the term ends. Without the reminder it does not renew, unless {B} agrees in writing.' : 'It renews only if both parties agree in writing.'],
  ] },
  ending: { title: 'Ending the contract', pack: 'termination', say: 'Both sides can get out, and a small mistake can be put right first.', find: /\b(?:termination|cancel(?:l?ation)?)\b/i, text: c => [
    ['Either party may terminate this Agreement for any reason with {notice} days\u2019 written notice.', 'Either party may also terminate it if the other party breaches it in an important way, such as by not paying, and does not fix this within {cure} days after being told in writing.'],
    [c.kind === 'services' ? 'When this Agreement ends, {B} must pay for the Work done until then, and {A} must hand over that Work and refund money paid for work that was not done.' : 'When this Agreement ends, each party must pay what it already owes and refund money it received for something it did not deliver.', 'Promises that are meant to last longer, such as those about payment, stay in force.'],
  ] },
  saleend: { title: 'If something goes wrong', say: 'What each side can do when the other does not keep its word.', text: c => [
    [`If one party does not do what it promised, the other must tell it in writing and give it {cure} days to fix the problem. After that, the other party may cancel (terminate) the sale. {B} then returns the Goods it has, and {A} returns the money it received.`],
  ] },
  talk: { title: 'Solving disputes', pack: 'disputes', say: 'Talking comes first, because a court case often costs more than the problem.', find: /\b(?:disputes?|mediat\w+)\b/i, text: c => [
    [`The parties must first try to settle a dispute by talking, within 14 days after one of them asks in writing.`, c.opt('mediation') && 'If that fails, they must try mediation with a neutral mediator and share its cost equally, before anyone goes to court.', c.opt('arbitration') ? 'If that fails, a neutral arbitrator chosen by both parties decides the dispute by binding arbitration in {state}. The parties share the cost of the arbitrator equally. Either party may use small claims court instead.' : 'If that fails, either party may go to a court in {state}.', 'Either party may ask a court for an urgent order at any time.'],
    ['The law of {state} applies to this Agreement.'],
  ] },
  general: { title: 'General terms', pack: 'general', say: 'Small rules that prevent large problems, such as no changes by word of mouth.', text: c => [
    [(/^(?:distribution|supply|partner)$/.test(c.kind) ? 'This Agreement, with its exhibit,' : 'This Agreement') + ' is the whole agreement and replaces earlier promises about the same subject. It can be changed only in writing, signed by both parties.', 'If a part of it cannot be enforced, the rest stays in force.', !c.short && 'Not using a right once does not mean giving it up.'],
    !/^(?:lease|loan|employment)$/.test(c.kind) && ['Neither party may transfer this Agreement to someone else without written consent from the other, which must not be refused without a good reason.'],
    ['Notices must be in writing and sent by mail, courier or email to the address next to the signature below.'],
    (c.many('A') || c.many('B')) && [`If ${c.many('A') && c.many('B') ? 'a party' : c.many('A') ? '{A}' : '{B}'} is more than one person, each of them is responsible for all of its duties.`],
  ] },
  does: { title: 'What each side does', say: 'The promises themselves, one by one.', text: c => [
    c.has('project') || !c.extras.length ? ['The parties make this Agreement for this purpose: {project}.'] : ['Each party makes the promises below in exchange for the promises of the other.'], ...c.extras.map(x => [x]),
    c.given('price') && ['{B} must pay {A} {price}, within {paydays} days after {A} has done its part.'],
  ] },
};

const OLD_TERMS = ['talk', 'general'];
// The kinds of contract the writer knows. `reads` are the types the reader should see in the finished draft.
// A is the side that gives (does the work, sells, lends), B is the side that pays or receives.
const DRAFT_KINDS = {
  nda: { title: 'Confidentiality Agreement', name: 'Confidentiality agreement (NDA)', reads: ['nda'], roles: ['Discloser', 'Recipient'], needs: ['purpose', 'secret', 'state'], clauses: ['purpose', 'secrets', 'keep', 'compelled', 'giveback', 'howlong', 'noright', 'order', ...OLD_TERMS] },
  services: { title: 'Services Agreement', name: 'Service or freelance agreement', reads: ['services', 'development'], roles: ['Contractor', 'Client'], needs: ['work', 'price', 'rate', 'upfront', 'start', 'due', 'paydays', 'notice', 'cure', 'checkdays', 'state'], clauses: ['work', 'help', 'fee', 'accept', 'quality', 'own', 'independent', 'confidential', 'nopoach', 'exclusive2', 'insurance', 'indemnity', 'cap', 'force', 'ending', ...OLD_TERMS] },
  sale: { title: 'Sale Agreement', name: 'Sale of goods or a vehicle', reads: ['sale', 'distribution'], roles: ['Seller', 'Buyer'], needs: ['item', 'price', 'upfront', 'deliver', 'place', 'warranty', 'checkdays', 'cure', 'state'], clauses: ['goods', 'buyprice', 'handover', 'inspect', 'warrant', 'saleend', 'insurance', 'indemnity', 'cap', 'force', ...OLD_TERMS] },
  loan: { title: 'Loan Agreement', name: 'Loan between people or small businesses', reads: ['loan'], roles: ['Lender', 'Borrower'], needs: ['amount', 'interest', 'installment', 'firstpay', 'repay', 'cure', 'state'], clauses: ['loan', 'repay', 'loanlate', 'collateral', ...OLD_TERMS] },
  lease: { title: 'Home Rental Agreement (Lease)', name: 'Home rental (lease)', reads: ['lease'], roles: ['Landlord', 'Tenant'], needs: ['address', 'rent', 'deposit', 'start', 'end', 'notice', 'cure', 'entry', 'refund', 'grace', 'state'], clauses: ['home', 'stay', 'rent', 'deposit', 'bills', 'upkeep', 'visit', 'pets', 'smoking', 'sublet', 'leasend', ...OLD_TERMS] },
  equiplease: { title: 'Equipment Rental Agreement', name: 'Equipment rental', reads: ['equiplease', 'lease'], roles: ['Owner', 'Renter'], needs: ['gear', 'rent', 'deposit', 'start', 'end', 'cure', 'state'], clauses: ['rental', 'rentpay', 'rentcare', 'rentend', 'insurance', 'indemnity', 'cap', 'ending', ...OLD_TERMS] },
  distribution: { title: 'Distribution Agreement', name: 'Distribution agreement (buying to resell)', reads: ['distribution'], roles: ['Supplier', 'Distributor'], needs: ['products', 'territory', 'minimum', 'term', 'start', 'paydays', 'lead', 'warranty', 'checkdays', 'notice', 'cure', 'state'], clauses: ['appoint', 'orders', 'prices', 'inspectp', 'medical', 'brand', 'insurance', 'indemnity', 'cap', 'confidential', 'exclusive2', 'nopoach', 'force', 'length', 'ending', 'stockend', ...OLD_TERMS] },
  supply: { title: 'Supply Agreement', name: 'Supply agreement (regular orders, no resale)', reads: ['distribution', 'sale'], roles: ['Supplier', 'Buyer'], needs: ['products', 'minimum', 'term', 'start', 'paydays', 'lead', 'raise', 'warranty', 'checkdays', 'notice', 'cure', 'state'], clauses: ['supply', 'orders', 'prices', 'inspectp', 'medical', 'insurance', 'indemnity', 'cap', 'confidential', 'force', 'length', 'ending', ...OLD_TERMS] },
  consignment: { title: 'Consignment Agreement', name: 'Consignment (selling goods for someone)', reads: ['consignment'], roles: ['Consignor', 'Consignee'], needs: ['item', 'commission', 'paydays', 'place', 'notice', 'cure', 'state'], clauses: ['consign', 'consignpay', 'consignrisk', 'insurance', 'cap', 'ending', ...OLD_TERMS] },
  agency: { title: 'Sales Representative Agreement', name: 'Sales representative on commission', reads: ['agency', 'services'], roles: ['Company', 'Representative'], needs: ['products', 'territory', 'commission', 'start', 'notice', 'cure', 'state'], clauses: ['agent', 'commission', 'agentstatus', 'confidential', 'nopoach', 'exclusive2', 'indemnity', 'cap', 'ending', ...OLD_TERMS] },
  employment: { title: 'Employment Agreement', name: 'Employment contract', reads: ['employment'], roles: ['Employer', 'Employee'], needs: ['job', 'pay', 'hours', 'start', 'leave', 'notice', 'state'], clauses: ['job', 'wages', 'timeoff', 'own', 'confidential', 'nopoach', 'exclusive2', 'jobend', ...OLD_TERMS] },
  license: { title: 'License Agreement', name: 'License (permission to use something)', reads: ['license'], roles: ['Licensor', 'Licensee'], needs: ['thing', 'uses', 'price', 'commission', 'term', 'paydays', 'notice', 'cure', 'state'], clauses: ['allow', 'licfee', 'confidential', 'indemnity', 'cap', 'length', 'ending', ...OLD_TERMS] },
  partner: { title: 'Collaboration Agreement', name: 'Working together on a project', reads: ['partner'], roles: ['First Partner', 'Second Partner'], needs: ['project', 'split', 'start', 'notice', 'cure', 'state'], clauses: ['together', 'profit', 'own', 'confidential', 'indemnity', 'cap', 'leaving', ...OLD_TERMS] },
  general: { title: 'Agreement', name: 'Agreement in your own words', reads: [], roles: ['First Party', 'Second Party'], needs: ['project', 'price', 'start', 'end', 'paydays', 'notice', 'cure', 'state'], clauses: ['does', 'confidential', 'insurance', 'indemnity', 'cap', 'force', 'ending', ...OLD_TERMS] },
};
CLAUSES.inspectp = { title: 'Checking and faulty products', say: 'Gives time to find faults, and says who pays for them.', text: c => [
  ['{B} has {checkdays} days after delivery to inspect the Products and may reject any that do not match the order. {A} promises that for {warranty} after delivery the Products will match their specifications and be free of defects in materials and workmanship.'],
  ['{A} must replace defective Products or refund the price, and must pay the shipping both ways. {B} may choose the refund if the replacement takes more than 30 days.'],
] };
DRAFT_FIELDS.faults = { type: 'text', blank: 'list the known faults, or write "none"', q: 'Which faults does the seller know about?', why: 'Hiding a known fault can undo an "as is" sale.' };
DRAFT_FIELDS.quantity = { type: 'text', blank: 'how many', q: 'How many are sold?', why: 'So nobody can deliver less, or claim it was more.' };
DRAFT_FIELDS.serial = { type: 'text', blank: 'VIN', q: 'What is the vehicle identification number (VIN)?', why: 'It is on the title, and it proves which car this is about.' };
DRAFT_FIELDS.mileage = { type: 'text', blank: 'miles on the odometer', q: 'How many miles does it have?', why: 'A wrong number here is a common reason for a court case.' };
DRAFT_FIELDS.raise = { type: 'pct', blank: 'highest price rise', q: 'How much may prices rise per year at most?', why: 'Without a limit, the price is not really agreed.' };
DRAFT_FIELDS.parts = { type: 'count', blank: 'number of payments', q: 'In how many parts is the price paid?', why: 'Paying in steps protects both sides.' };
DRAFT_FIELDS.gearno = { type: 'text', blank: 'serial number', q: 'What is the serial number of the equipment?', why: 'It proves which machine was rented.' };
DRAFT_FIELDS.count = { type: 'count', blank: 'number of payments', q: 'How many payments?', why: 'It shows when the loan is finished.' };

// Things this program should not write. Better no paper than a wrong one.
const NOT_WRITTEN = [
  [/\b(?:last will|will and testament|my will|living will|write (?:me )?a will|living trust|family trust|trust agreement)\b/i, 'a will or a trust'],
  [/\b(?:divorce|custody|child support|alimony|separation agreement|prenup\w*|postnup\w*|adoption)\b/i, 'a family law paper such as a divorce, custody or marriage agreement'],
  [/\b(?:power of attorney|advance directive)\b/i, 'a power of attorney'],
  [/\b(?:lawsuit papers|court (?:filing|motion|petition)|affidavit|summons|subpoena)\b/i, 'a court paper'],
  [/\b(?:visa|green card|immigration|asylum) (?:application|petition|form|papers?)\b/i, 'an immigration paper'],
  [/\b(?:property deed|quit ?claim|warranty deed|a deed\b|mortgage)\b/i, 'a deed or a mortgage'],
  [/\b(?:sell|selling|buy|buying|sale of|purchase of|purchasing) (?:(?:my|our|a|the|his|her|their|this) )?(?:\w+ ){0,2}(?:house|home|condo|land|lot|real estate|building|townhouse)\b(?! (?:theater|gym|appliance|goods|decor))/i, 'the sale of a home, land or building'],
  [/\b(?:sell|selling|buy|buying|sale of|purchase of) (?:(?:my|our|a|the|his|her|their) )?(?:\w+ ){0,2}(?:business|company|shares|stock in|restaurant|practice)\b(?!'s| cards?| laptops?| suits?| phones?| car| van)/i, 'the sale of a business or its shares'],
  [/\b(?:SAFE note|convertible note|investment agreement|shareholders?'? agreement|operating agreement|merger agreement|agreement (?:of|for a) merger|franchise (?:agreement|contract))\b/i, 'a paper about shares, investments, mergers or franchises'],
  [/\b(?:liability waiver|release of liability|waiver form)\b/i, 'a liability waiver'],
  [/\b(?:business associate|BAA)\b/i, 'a HIPAA business associate agreement'],
  [/\b(?:terms of (?:service|use)|privacy policy|terms and conditions)\b/i, 'website terms or a privacy policy'],
  [/\b(?:commercial lease|(?:office|retail|warehouse|shop|store) (?:space )?lease|lease (?:for|of) (?:an? |my |our |the )?(?:office|shop|store|warehouse|restaurant)|rent(?:ing)? (?:out )?(?:an? |my |our |the )?(?:office|shop|store|warehouse|restaurant)\b)/i, 'the lease of a business space'],
];
