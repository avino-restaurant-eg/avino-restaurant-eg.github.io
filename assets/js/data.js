/* Avino seed data */
const IMG = n => `assets/img/${n}.jpg`;

const OPT = {
  pizza: [
    { id: 'size', name: 'الحجم', required: true, multi: false, choices: [
      { id: 's', name: 'صغير (22 سم)', price: -20 }, { id: 'm', name: 'وسط (30 سم)', price: 0 }, { id: 'l', name: 'كبير (40 سم)', price: 45 }] },
    { id: 'crust', name: 'نوع العجينة', required: true, multi: false, choices: [
      { id: 'classic', name: 'عجينة كلاسيك', price: 0 }, { id: 'cheese', name: 'أطراف جبنة', price: 20 }, { id: 'thin', name: 'عجينة رقيقة', price: 0 }] },
    { id: 'extras', name: 'إضافات', required: false, multi: true, choices: [
      { id: 'cheese', name: 'جبنة موتزاريلا زيادة', price: 25 }, { id: 'pep', name: 'بيبروني', price: 30 },
      { id: 'mush', name: 'مشروم', price: 15 }, { id: 'olive', name: 'زيتون', price: 10 }] }
  ],
  burger: [
    { id: 'patty', name: 'الحجم', required: true, multi: false, choices: [
      { id: 'single', name: 'سنجل', price: 0 }, { id: 'double', name: 'دوبل', price: 40 }] },
    { id: 'extras', name: 'إضافات', required: false, multi: true, choices: [
      { id: 'cheese', name: 'شريحة جبنة شيدر', price: 15 }, { id: 'bacon', name: 'بيف بيكون', price: 25 },
      { id: 'fries', name: 'بطاطس مقلية مع الأوردر', price: 30 }, { id: 'jalap', name: 'هالبينو', price: 10 }] }
  ],
  pasta: [
    { id: 'protein', name: 'الإضافة', required: true, multi: false, choices: [
      { id: 'plain', name: 'بدون إضافة', price: 0 }, { id: 'chicken', name: 'دجاج مشوي', price: 40 }, { id: 'shrimp', name: 'جمبري', price: 65 }] },
    { id: 'extras', name: 'إضافات', required: false, multi: true, choices: [
      { id: 'parm', name: 'بارميزان', price: 15 }, { id: 'mush', name: 'مشروم', price: 20 }] }
  ],
  grill: [
    { id: 'side', name: 'مع الطبق', required: true, multi: false, choices: [
      { id: 'none', name: 'بدون', price: 0 }, { id: 'rice', name: 'أرز بالخلطة', price: 25 }, { id: 'bread', name: 'عيش بلدي', price: 10 }] },
    { id: 'extras', name: 'إضافات', required: false, multi: true, choices: [
      { id: 'salad', name: 'سلطة خضراء', price: 20 }, { id: 'tahina', name: 'طحينة', price: 15 }, { id: 'chili', name: 'شطة حارة', price: 0 }] }
  ],
  drinks: [
    { id: 'size', name: 'الحجم', required: true, multi: false, choices: [
      { id: 'm', name: 'وسط 400 مل', price: 0 }, { id: 'l', name: 'كبير 600 مل', price: 10 }] },
    { id: 'ice', name: 'الثلج', required: true, multi: false, choices: [
      { id: 'normal', name: 'ثلج عادي', price: 0 }, { id: 'no', name: 'بدون ثلج', price: 0 }, { id: 'extra', name: 'ثلج زيادة', price: 0 }] }
  ],
  none: []
};

const CATEGORIES = [
  { id: 'pizza', name: 'بيتزا', img: IMG('margherita') },
  { id: 'burger', name: 'برجر', img: IMG('classic-burger') },
  { id: 'pasta', name: 'باستا', img: IMG('alfredo') },
  { id: 'grill', name: 'مشويات', img: IMG('kebab') },
  { id: 'starters', name: 'مقبلات', img: IMG('hummus') },
  { id: 'desserts', name: 'حلويات', img: IMG('kunafa') },
  { id: 'drinks', name: 'مشروبات', img: IMG('mango') }
];

const ITEMS = [
  { id: 'p1', cat: 'pizza', name: 'بيتزا مارجريتا', desc: 'صلصة طماطم إيطالي، موتزاريلا طازة، ريحان', price: 165, img: IMG('margherita'), tags: ['مميز'], opts: OPT.pizza },
  { id: 'p2', cat: 'pizza', name: 'بيتزا بيبروني', desc: 'بيبروني حار، موتزاريلا، صلصة بيتزا', price: 195, img: IMG('pepperoni'), tags: ['الأكثر طلباً'], opts: OPT.pizza },
  { id: 'p3', cat: 'pizza', name: 'بيتزا دجاج باربكيو', desc: 'دجاج مشوي، صوص باربكيو، بصل أحمر، جبنة', price: 210, img: IMG('bbq-chicken'), tags: [], opts: OPT.pizza },
  { id: 'p4', cat: 'pizza', name: 'بيتزا خضار', desc: 'فلفل ألوان، مشروم، زيتون، طماطم شيري', price: 175, img: IMG('veggie-pizza'), tags: ['نباتي'], opts: OPT.pizza },
  { id: 'b1', cat: 'burger', name: 'برجر كلاسيك', desc: 'لحم بقري 150 جم، خس، طماطم، صوص أفينو', price: 145, img: IMG('classic-burger'), tags: [], opts: OPT.burger },
  { id: 'b2', cat: 'burger', name: 'تشيز برجر دوبل', desc: 'قطعتين لحم، جبنة شيدر مزدوجة، مخلل', price: 195, img: IMG('cheese-burger'), tags: ['الأكثر طلباً'], opts: OPT.burger },
  { id: 'b3', cat: 'burger', name: 'برجر دجاج مقرمش', desc: 'صدور دجاج مقرمشة، كول سلو، مايونيز ثوم', price: 160, img: IMG('chicken-burger'), tags: [], opts: OPT.burger },
  { id: 'b4', cat: 'burger', name: 'برجر كفتة مشوية', desc: 'كفتة لحم مشوية على الفحم، طحينة، بصل', price: 155, img: IMG('kofta-burger'), tags: [], opts: OPT.burger },
  { id: 'pa1', cat: 'pasta', name: 'باستا ألفريدو', desc: 'صوص كريمة، بارميزان، مشروم، دجاج مشوي', price: 185, img: IMG('alfredo'), tags: ['مميز'], opts: OPT.pasta },
  { id: 'pa2', cat: 'pasta', name: 'بيني أرابياتا', desc: 'صوص طماطم حار، ثوم، فلفل أحمر', price: 165, img: IMG('arrabbiata'), tags: ['حار'], opts: OPT.pasta },
  { id: 'pa3', cat: 'pasta', name: 'لازانيا باللحمة', desc: 'طبقات باستا، لحم مفروم، بشاميل، جبنة', price: 195, img: IMG('lasagna'), tags: [], opts: OPT.pasta },
  { id: 'g1', cat: 'grill', name: 'كباب مشوي', desc: 'كباب لحم على الفحم، بقدونس، بصل، خبز', price: 240, img: IMG('kebab'), tags: ['مميز'], opts: OPT.grill },
  { id: 'g2', cat: 'grill', name: 'شاورما لحم', desc: 'شاورما لحم متبلة، طحينة، مخلل، عيش صاج', price: 190, img: IMG('shawarma'), tags: ['الأكثر طلباً'], opts: OPT.grill },
  { id: 'g3', cat: 'grill', name: 'فراخ مندي', desc: 'نصف فرخة مندي على الفحم مع أرز بسمتي', price: 220, img: IMG('mandi'), tags: [], opts: OPT.grill },
  { id: 'g4', cat: 'grill', name: 'ستيك لحم', desc: 'ستيك 250 جم، صوص فلفل، بطاطس مشوية', price: 320, img: IMG('steak'), tags: [], opts: OPT.grill },
  { id: 'g5', cat: 'grill', name: 'ريش غنم مشوية', desc: 'ريش غنم طازة على الفحم مع توابل أفينو', price: 340, img: IMG('lamb-chops'), tags: ['مميز'], opts: OPT.grill },
  { id: 's1', cat: 'starters', name: 'حمص بالطحينة', desc: 'حمص كريمي، زيت زيتون، صنوبر', price: 65, img: IMG('hummus'), tags: [], opts: OPT.none },
  { id: 's2', cat: 'starters', name: 'فلافل', desc: '8 قطع فلافل مقرمشة مع طحينة', price: 55, img: IMG('falafel'), tags: ['نباتي'], opts: OPT.none },
  { id: 's3', cat: 'starters', name: 'بطاطس مقلية', desc: 'بطاطس مقرمشة مع صوص جبنة', price: 45, img: IMG('fries'), tags: [], opts: OPT.none },
  { id: 's4', cat: 'starters', name: 'ونجز حار', desc: '8 قطع ونجز بصوص بافلو', price: 120, img: IMG('wings'), tags: ['حار'], opts: OPT.none },
  { id: 's5', cat: 'starters', name: 'سلطة سيزر', desc: 'خس روماني، دجاج مشوي، بارميزان، صوص سيزر', price: 85, img: IMG('caesar'), tags: [], opts: OPT.none },
  { id: 's6', cat: 'starters', name: 'عيش بالثوم', desc: 'عيش إيطالي بالثوم والزبدة والجبنة', price: 55, img: IMG('garlic-bread'), tags: [], opts: OPT.none },
  { id: 's7', cat: 'starters', name: 'ناتشوز بالجبنة', desc: 'ناتشوز مقرمش، صوص جبنة، هالبينو', price: 95, img: IMG('nachos'), tags: [], opts: OPT.none },
  { id: 's8', cat: 'starters', name: 'شوربة عدس', desc: 'شوربة عدس دافئة مع عيش محمص', price: 60, img: IMG('soup'), tags: [], opts: OPT.none },
  { id: 'd1', cat: 'desserts', name: 'تشيز كيك', desc: 'تشيز كيك نيويورك مع صوص فراولة', price: 85, img: IMG('cheesecake'), tags: ['مميز'], opts: OPT.none },
  { id: 'd2', cat: 'desserts', name: 'براوني بالشوكولاتة', desc: 'براوني ساخن مع آيس كريم فانيليا', price: 75, img: IMG('brownie'), tags: [], opts: OPT.none },
  { id: 'd3', cat: 'desserts', name: 'كنافة بالمكسرات', desc: 'كنافة طازة بالسمن البلدي والفستق', price: 90, img: IMG('kunafa'), tags: ['الأكثر طلباً'], opts: OPT.none },
  { id: 'd4', cat: 'desserts', name: 'بقلاوة', desc: 'بقلاوة بالمكسرات والعسل، 6 قطع', price: 80, img: IMG('baklava'), tags: [], opts: OPT.none },
  { id: 'd5', cat: 'desserts', name: 'تيراميسو', desc: 'تيراميسو إيطالي بالقهوة والمسكربوني', price: 85, img: IMG('tiramisu'), tags: [], opts: OPT.none },
  { id: 'dr1', cat: 'drinks', name: 'ليموناضة', desc: 'ليمون طازج، نعناع، سكر', price: 45, img: IMG('lemonade'), tags: [], opts: OPT.drinks },
  { id: 'dr2', cat: 'drinks', name: 'موهيتو', desc: 'نعناع، ليمون، صودا', price: 55, img: IMG('mojito'), tags: [], opts: OPT.drinks },
  { id: 'dr3', cat: 'drinks', name: 'عصير مانجو', desc: 'مانجو طبيعي 100%', price: 50, img: IMG('mango'), tags: [], opts: OPT.drinks },
  { id: 'dr4', cat: 'drinks', name: 'ميلك شيك', desc: 'ميلك شيك شوكولاتة أو فانيليا', price: 70, img: IMG('milkshake'), tags: [], opts: OPT.drinks },
  { id: 'dr5', cat: 'drinks', name: 'مشروب غازي', desc: 'كولا / سفن / سبرايت', price: 25, img: IMG('cola'), tags: [], opts: OPT.drinks },
  { id: 'dr6', cat: 'drinks', name: 'مياه معدنية', desc: 'زجاجة 600 مل', price: 15, img: IMG('water'), tags: [], opts: OPT.drinks },
  { id: 'dr7', cat: 'drinks', name: 'قهوة إسبريسو', desc: 'إسبريسو دوبل', price: 35, img: IMG('coffee'), tags: [], opts: OPT.drinks },
  { id: 'dr8', cat: 'drinks', name: 'شاي بالنعناع', desc: 'شاي مصري طازج بالنعناع', price: 25, img: IMG('tea'), tags: [], opts: OPT.drinks }
];

const PROMOS = [
  { code: 'AVINO10', type: 'percent', value: 10, min: 150, desc: 'خصم 10% على أي أوردر فوق 150 جنيه' },
  { code: 'WELCOME25', type: 'fixed', value: 25, min: 100, desc: 'خصم 25 جنيه لأول أوردر' },
  { code: 'FREEDEL', type: 'delivery', value: 0, min: 200, desc: 'توصيل مجاني للأوردرات فوق 200 جنيه' }
];

/* نقاط الولاء: القيم الحقيقية في Supabase (avino_config) ودي القيم الافتراضية لو النت قطع */
const LOYALTY = { earn_per: 10, point_value: 0.2, min_redeem: 100, max_pct: 50 };

const SETTINGS = {
  name: 'أفينو',
  tagline: 'مطبخ متوسطي • مشويات • بيتزا',
  phone: '01285252759',
  whatsapp: '01285252759',
  address: 'بورسعيد - شارع الجمهورية',
  open: true,
  hoursFrom: '11:00',
  hoursTo: '02:00',
  deliveryFee: 25,
  minOrder: 100,
  prepMinutes: 25,
  announcement: 'توصيل مجاني للأوردرات فوق 200 جنيه — كود FREEDEL',
  areas: ['الشرق', 'المناخ', 'العرب', 'الضواحي', 'الزهور', 'بورفؤاد'],
  adminPass: 'avino2026'
};

const STATUS = {
  new: { label: 'طلب جديد', cls: 'st-new', next: 'accepted' },
  accepted: { label: 'تم القبول', cls: 'st-accepted', next: 'preparing' },
  preparing: { label: 'قيد التحضير', cls: 'st-preparing', next: 'delivering' },
  delivering: { label: 'في الطريق', cls: 'st-delivering', next: 'done' },
  done: { label: 'تم التسليم', cls: 'st-done', next: null },
  cancelled: { label: 'ملغي', cls: 'st-cancelled', next: null }
};
