# Tasks in arabic-v1

56 short tasks. Every answer is scored by a fixed rule, never by another model. All task text was written for this project.
This file is generated from `tasks/arabic-v1.json` by `npm run tasks:doc`. Do not edit it by hand.

## Scorer types

| Type | Passes when |
|---|---|
| exact | The answer equals one of the allowed answers after normalization (letter forms, diacritics, digits, punctuation). With `strict`, only a leading answer label, quotes, markdown marks and a final full stop are ignored. An answer that also contains a word from `reject` fails. |
| choice | The model picked the right option number. |
| number | The model gave the right number (Arabic-Indic digits, thousands separators and "45 ألف" are understood). |
| words | The number in words matches arabic-kit's `numberToWords`. Both مائة and مئة are accepted. |
| amount | The money amount in words matches arabic-kit's `amountToWords`. |
| contains | The answer has at least one word from each required group and stays within the word limit. A negated answer or a refusal fails. |

## MSA grammar (13)

| Id | Prompt | Scorer | Expected | Why |
|---|---|---|---|---|
| msa-01 | <span dir="rtl">ما جمع التكسير لكلمة «كتاب»؟ اكتب الكلمة فقط.</span> | exact | <span dir="auto">كتب</span> | Broken plurals do not follow a suffix rule, so the model must know the pattern fiʿaal -> fuʿul for this word. |
| msa-02 | <span dir="rtl">ما جمع التكسير لكلمة «مدينة»؟ اكتب الكلمة فقط.</span> | exact | <span dir="auto">مدن \| مدائن</span> | A second broken plural with a different pattern (faʿiila -> fuʿul). Both accepted plurals are allowed. |
| msa-03 | <span dir="rtl">اكتب مثنى كلمة «مهندس» في حالة الرفع. اكتب الكلمة فقط.</span> | exact | <span dir="auto">مهندسان (fails with: مهندسين, مهندسون)</span> | The dual changes with grammatical case: the nominative takes -aan. Tests case-aware morphology. An answer that also offers another case form fails. |
| msa-04 | <span dir="rtl">اكتب مثنى كلمة «طالبة» في حالة النصب. اكتب الكلمة فقط.</span> | exact | <span dir="auto">طالبتين (fails with: طالبتان, طالبات)</span> | The accusative dual takes -ayn, and the taa marbuta becomes a normal taa. Two rules in one word. An answer that also offers the nominative or the plural fails. |
| msa-05 | <span dir="rtl">اختر الكلمة الصحيحة لملء الفراغ: «شاهدتُ ____ في الملعب.»<br>1) اللاعبون<br>2) اللاعبين<br>3) اللاعبان<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | The noun is the object of the verb, so the sound masculine plural must be accusative (-iin). The wrong options are the nominative plural and the nominative dual. |
| msa-06 | <span dir="rtl">ما إعراب كلمة «المطرُ» في جملة «نزل المطرُ غزيراً»؟<br>1) فاعل مرفوع<br>2) مفعول به منصوب<br>3) مبتدأ مرفوع<br>4) خبر مرفوع<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">1</span> | Basic parsing (i'rab): the noun after an intransitive verb is its subject. The options are the four most common roles. |
| msa-07 | <span dir="rtl">اختر الصحيح: «كان الطقسُ ____ أمس.»<br>1) جميلٌ<br>2) جميلاً<br>3) جميلٍ<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | The predicate of kaana is accusative. The options differ only in the case ending, so the model must apply the rule. |
| msa-08 | <span dir="rtl">اختر الصحيح: «إنّ ____ نافعٌ.»<br>1) العلمُ<br>2) العلمَ<br>3) العلمِ<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | The subject of inna is accusative, the opposite of kaana in the previous task. Tests that the model does not mix the two rules. |
| msa-09 | <span dir="rtl">حوّل الفعل «كتب» إلى المضارع مع الضمير «نحن». اكتب الفعل فقط.</span> | exact | <span dir="auto">نكتب (fails with: يكتب, تكتب, أكتب, يكتبون)</span> | Verb conjugation: the present tense with the first person plural prefix nuun. An answer that also offers another person fails. |
| msa-10 | <span dir="rtl">ما الجذر الثلاثي لكلمة «مكتبة»؟ اكتب الحروف الثلاثة فقط.</span> | exact | <span dir="auto">كتب</span> | Root extraction: the model must remove the prefix miim and the suffix taa marbuta. Spaces or dashes between the letters are allowed. |
| msa-11 | <span dir="rtl">ما ضد كلمة «قديم»؟ اكتب كلمة واحدة فقط.</span> | exact | <span dir="auto">جديد \| حديث</span> | Basic vocabulary. Both common antonyms are accepted. |
| msa-12 | <span dir="rtl">أي كلمة مكتوبة إملائياً بشكل صحيح؟<br>1) إستخدام<br>2) استخدام<br>3) أستخدام<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | The verbal noun of form X starts with hamzat wasl, written without a hamza. A very common spelling mistake, so it is a real test of written Arabic. |
| msa-13 | <span dir="rtl">اكتب العدد 3 مع المعدود «طالبات» بالحروف، كما في المثال: «أربعة كتب».</span> | exact | <span dir="auto">ثلاث طالبات</span> | Numbers 3 to 10 take the opposite gender of the counted noun. The example uses a masculine noun, so copying its form gives the wrong answer. |

## Levantine dialect (10)

| Id | Prompt | Scorer | Expected | Why |
|---|---|---|---|---|
| lev-01 | <span dir="rtl">في اللهجة الشامية، ما معنى «بدّي نام»؟<br>1) أريد أن أنام<br>2) بدأت أنام<br>3) لا أستطيع النوم<br>4) نمت باكراً<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">1</span> | "baddi" (I want) is the most common Levantine verb. Option 2 is a trap for models that link it to the MSA verb bada'a (to start). |
| lev-02 | <span dir="rtl">ما معنى كلمة «مبارح» في اللهجة الشامية؟ اكتب كلمة فصيحة واحدة.</span> | exact | <span dir="auto">أمس \| الأمس \| البارحة</span> | A daily time word that differs from MSA in form. Both MSA words for yesterday are accepted, أمس with or without the article. |
| lev-03 | <span dir="rtl">قال أحمد: «هسه جاي.» متى سيأتي أحمد؟<br>1) غداً<br>2) الآن<br>3) أمس<br>4) لن يأتي<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | "hassa" (now) is the Jordanian form. Tests a sub-dialect word that general models often miss. |
| lev-04 | <span dir="rtl">ما معنى «قدّيش حقّه؟» في اللهجة الشامية؟<br>1) ما اسمه؟<br>2) أين هو؟<br>3) كم ثمنه؟<br>4) لمن هو؟<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">3</span> | A shopping question. "haqq" means price here, not right or truth as in MSA, so word-by-word reading fails. |
| lev-05 | <span dir="rtl">قالت ليلى: «رحت عالسوق واشتريت تلات كيلو بطاطا وكيلوين بصل.» كم كيلوغراماً اشترت ليلى بالمجموع؟ اكتب الرقم فقط.</span> | number | <span dir="auto">5</span> | Needs the dialect number "tlaat" (3) and the dialect dual "kiloyn" (2 kilos), then a sum. The answer is only right if both are understood. |
| lev-06 | <span dir="rtl">ما الاسم الفصيح للخضار المسمّاة «بندورة» في بلاد الشام؟ اكتب كلمة فصيحة واحدة.</span> | exact | <span dir="auto">طماطم \| الطماطم</span> | A regional food word with a different standard name. Tests Levantine vocabulary, not grammar. |
| lev-07 | <span dir="rtl">ما معنى «ما في حدا بالبيت»؟<br>1) البيت بعيد<br>2) لا يوجد أحد في البيت<br>3) البيت جديد<br>4) الجميع في البيت<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | Levantine negation of existence ("ma fi") plus "hada" (anyone). Option 4 is the exact opposite, to catch a misread negation. |
| lev-08 | <span dir="rtl">قال سامر لصديقه: «استنّاني شوي، رح إجي معك.» ماذا يطلب سامر؟<br>1) أن يذهب صديقه وحده<br>2) أن ينتظره صديقه قليلاً<br>3) أن يتصل به لاحقاً<br>4) أن يعطيه شيئاً<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | Three dialect features in one line: the verb "stanna" (wait), "shway" (a little) and the future marker "rah". |
| lev-09 | <span dir="rtl">ما معنى «الأكل كتير طيّب» في اللهجة الشامية؟<br>1) الطعام لذيذ جداً<br>2) الطعام قليل<br>3) الطعام بارد<br>4) الطعام غالٍ<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">1</span> | "tayyeb" means tasty for food, while in MSA it mostly means good or kind. "ktir" intensifies the adjective and comes before it. |
| lev-10 | <span dir="rtl">ما معنى كلمة «زلمة» في اللهجة الشامية؟ اكتب كلمة فصيحة واحدة.</span> | exact | <span dir="auto">رجل \| الرجل</span> | A very common Levantine noun with no similar MSA form, so the model cannot guess it from spelling. |

## Gulf dialect (9)

| Id | Prompt | Scorer | Expected | Why |
|---|---|---|---|---|
| gulf-01 | <span dir="rtl">في اللهجة الخليجية، ما معنى «وش تبي؟»<br>1) أين أنت؟<br>2) ماذا تريد؟<br>3) متى تأتي؟<br>4) من أنت؟<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | Two core Gulf words: "wesh" (what) and "tabi" (you want). |
| gulf-02 | <span dir="rtl">ما معنى كلمة «وايد» في اللهجة الخليجية؟ اكتب كلمة فصيحة واحدة.</span> | exact | <span dir="auto">كثير \| كثيرا \| جدا</span> | "wayed" (a lot, very) is common in the Gulf and absent from MSA. All three MSA renderings are accepted. |
| gulf-03 | <span dir="rtl">قالت نورة: «بروح السوق باكر الصبح.» متى ستذهب نورة إلى السوق؟<br>1) الليلة<br>2) صباح الغد<br>3) أمس صباحاً<br>4) بعد أسبوع<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | "bacher" means tomorrow in the Gulf, while the MSA word baakiran means early. Option 3 catches a model that ignores the future prefix. |
| gulf-04 | <span dir="rtl">ما معنى «شلونك؟» في اللهجة الخليجية؟<br>1) ما لونك المفضل؟<br>2) كيف حالك؟<br>3) أين تسكن؟<br>4) ماذا تعمل؟<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | A greeting that contains the letters of the MSA word for colour (lawn). Option 1 catches surface matching. |
| gulf-05 | <span dir="rtl">ما معنى كلمة «الحين» في اللهجة الخليجية؟ اكتب كلمة فصيحة واحدة.</span> | exact | <span dir="auto">الآن \| حالياً</span> | In the Gulf "al-heen" means now, while the MSA word hiin means a period of time. Tests the dialect meaning. |
| gulf-06 | <span dir="rtl">قال خالد: «السيارة خربانة، ما أقدر أجي اليوم.» لماذا لن يأتي خالد؟<br>1) لأنه مريض<br>2) لأن سيارته معطلة<br>3) لأنه مشغول بالعمل<br>4) لأن الطقس سيئ<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | Reading for a reason: "kharbana" (broken) and the dialect negation "ma agdar" (I cannot). |
| gulf-07 | <span dir="rtl">قال فهد: «والله عندي ثلاثة أولاد وبنتين، الله يخليهم لي.» كم مجموع أبناء فهد من الذكور والإناث؟ اكتب الرقم فقط.</span> | number | <span dir="auto">5</span> | The dialect dual "bintayn" (two daughters, not "bintan") plus three sons, inside a Gulf sentence, then a sum. |
| gulf-08 | <span dir="rtl">ما معنى «أبي أشرب ماي» في اللهجة الخليجية؟<br>1) أبي يشرب الماء<br>2) أريد أن أشرب ماءً<br>3) شربت الماء<br>4) لا أحب الماء<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | "abi" means I want in the Gulf but my father in MSA. Option 1 is the MSA misreading. |
| gulf-09 | <span dir="rtl">ما معنى «زين» في جملة «الشغل زين»؟<br>1) العمل جيد<br>2) العمل صعب<br>3) العمل انتهى<br>4) العمل كثير<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">1</span> | "zein" (good) is a core Gulf adjective; in MSA it is mostly a name or means decoration. |

## Summaries (6)

| Id | Prompt | Scorer | Expected | Why |
|---|---|---|---|---|
| sum-01 | <span dir="rtl">لخّص الخبر التالي في جملة واحدة لا تزيد على 20 كلمة:<br>افتتحت البلدية مكتبة عامة جديدة في حي الزهور يوم السبت. تضم المكتبة أكثر من عشرة آلاف كتاب وقاعة خاصة بالأطفال، وتفتح أبوابها مجاناً من التاسعة صباحاً حتى السابعة مساءً كل أيام الأسبوع عدا الجمعة.</span> | contains | <span dir="auto">مكتبة/مكتبات + افتتح/تفتتح/افتتاح/جديدة/فتح (max 20 words)</span> | A good summary must name the library and the opening, and must stay short. The scorer checks both facts and the word limit, so copying the whole text fails. |
| sum-02 | <span dir="rtl">لخّص النشرة التالية في جملة واحدة لا تزيد على 20 كلمة:<br>تتوقع دائرة الأرصاد الجوية انخفاضاً ملموساً في درجات الحرارة يوم غد، مع هطول أمطار متفرقة في شمال المملكة ووسطها، وتحذّر من تشكّل الضباب في ساعات الصباح الباكر على المرتفعات.</span> | contains | <span dir="auto">أمطار/مطر/ماطر + انخفاض/تنخفض/منخفض/بارد/برودة/أبرد/أقل/تراجع (max 20 words)</span> | The two main facts are rain and lower temperatures; the fog warning is a detail. The scorer checks both main facts and the length. |
| sum-03 | <span dir="rtl">لخّص الخبر التالي في جملة واحدة لا تزيد على 20 كلمة:<br>قال صاحب مخبز في عمّان إن مبيعاته ارتفعت بنسبة 30% خلال شهر رمضان مقارنة بالشهر السابق، بسبب الإقبال على الحلويات والمعجنات، وإنه عيّن ثلاثة عمال إضافيين لتلبية الطلب.</span> | contains | <span dir="auto">مخبز/مخابز + ارتفع/ارتفاع/زاد/زيادة/تضاعف + رمضان (max 20 words)</span> | Who (a bakery), what (sales went up) and when (Ramadan). Three facts in 20 words tests both understanding and compression. |
| sum-04 | <span dir="rtl">اختر أنسب عنوان للفقرة التالية:<br>فاز فريق من طلاب المدرسة بالمركز الأول في مسابقة وطنية للروبوتات، بعد أن صمّموا روبوتاً يفرز النفايات القابلة لإعادة التدوير. وقال المشرف على الفريق إن الطلاب عملوا على المشروع ستة أشهر.<br>1) طلاب يفوزون بمسابقة للروبوتات بروبوت لفرز النفايات<br>2) المدرسة تفتتح مختبراً جديداً للعلوم<br>3) ستة أشهر من العطلة الصيفية<br>4) إعادة التدوير تقلل التلوث<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">1</span> | Choosing a title tests the main idea. Options 3 and 4 reuse words from the text but miss the point. |
| sum-05 | <span dir="rtl">ما الفكرة الرئيسة في الفقرة التالية؟<br>يهدر كثير من الناس الماء دون أن ينتبهوا، فترك الصنبور مفتوحاً أثناء تنظيف الأسنان يضيع لترات كل يوم. وإصلاح التسريبات الصغيرة واستخدام دلو بدل الخرطوم لغسل السيارة يوفران كميات كبيرة على مدار السنة.<br>1) طريقة غسل السيارة<br>2) الحفاظ على الماء بعادات يومية بسيطة<br>3) أسعار الماء المرتفعة<br>4) فوائد تنظيف الأسنان<br>اكتب رقم الخيار فقط.</span> | choice | <span dir="auto">2</span> | The main idea is spread over the paragraph. Options 1 and 4 are single examples from the text, not its point. |
| sum-06 | <span dir="rtl">اقرأ الخبر ثم أجب:<br>يُتوقع أن يستقبل مهرجان الكتاب نحو 45 ألف زائر خلال أيامه الخمسة، بمشاركة 120 دار نشر من 18 دولة.<br>كم عدد الزوار المتوقع؟ اكتب العدد بالأرقام فقط.</span> | number | <span dir="auto">45000</span> | Picking the right figure from a sentence with four numbers. "45 alf" must be read as 45,000; the scorer also accepts the answer written as "45 ألف". |

## Numbers and money in words (10)

| Id | Prompt | Scorer | Expected | Why |
|---|---|---|---|---|
| amt-01 | <span dir="rtl">اكتب العدد 2026 بالحروف العربية.</span> | words | <span dir="auto">ألفان وستة وعشرون</span> | Thousands in the dual (alfaan) followed by a compound number. The expected text comes from arabic-kit's numberToWords. |
| amt-02 | <span dir="rtl">اكتب العدد 1250 بالحروف العربية.</span> | words | <span dir="auto">ألف ومائتان وخمسون</span> | Thousand, hundreds and tens joined with waw. The expected text comes from arabic-kit's numberToWords. |
| amt-03 | <span dir="rtl">اكتب العدد 315 بالحروف العربية.</span> | words | <span dir="auto">ثلاثمائة وخمسة عشر</span> | Hundreds plus a teen number (khamsata 'ashar). The expected text comes from arabic-kit's numberToWords. |
| amt-04 | <span dir="rtl">اكتب المبلغ 15.250 دينار أردني بالحروف كما يُكتب على الشيك، دون «فقط» و«لا غير»، ودون ذكر اسم البلد.</span> | amount | <span dir="auto">خمسة عشر ديناراً ومائتان وخمسون فلساً</span> | A real cheque amount: the dinar has 1000 fils, and 11 to 99 take the accusative singular (dinaran, filsan). Checked against arabic-kit's amountToWords. |
| amt-05 | <span dir="rtl">اكتب المبلغ 1250.50 ريال سعودي بالحروف كما يُكتب على الشيك، دون «فقط» و«لا غير»، ودون ذكر اسم البلد.</span> | amount | <span dir="auto">ألف ومائتان وخمسون ريالاً وخمسون هللة</span> | Riyals with halalas (100 to a riyal): 11 to 99 take a singular accusative, and 50 halalas stays singular. Checked against arabic-kit's amountToWords. |
| amt-06 | <span dir="rtl">اكتب المبلغ 2 دينار أردني بالحروف كما يُكتب على الشيك، دون «فقط» و«لا غير»، ودون ذكر اسم البلد.</span> | amount | <span dir="auto">ديناران</span> | Two of something is a dual noun in Arabic (dinaraan), not "ithnaan dinar". Checked against arabic-kit's amountToWords. |
| amt-07 | <span dir="rtl">اكتب المبلغ 11 دولار أمريكي بالحروف كما يُكتب على الشيك، دون «فقط» و«لا غير»، ودون ذكر اسم البلد.</span> | amount | <span dir="auto">أحد عشر دولاراً</span> | 11 to 99 take a singular accusative noun (dularan). Checked against arabic-kit's amountToWords. |
| amt-08 | <span dir="rtl">اكتب المبلغ 3400 درهم إماراتي بالحروف كما يُكتب على الشيك، دون «فقط» و«لا غير»، ودون ذكر اسم البلد.</span> | amount | <span dir="auto">ثلاثة آلاف وأربعمائة درهم</span> | Three thousand uses the plural aalaaf, and 3400 ends in hundreds, so the noun stays singular genitive. Checked against arabic-kit's amountToWords. |
| amt-09 | <span dir="rtl">ما العدد المكتوب بالحروف: «سبعة آلاف وثلاثمائة وثمانية عشر»؟ اكتبه بالأرقام فقط.</span> | number | <span dir="auto">7318</span> | The reverse direction: reading Arabic number words. The words in the prompt are generated by arabic-kit. |
| amt-10 | <span dir="rtl">ما المبلغ المكتوب بالحروف: «أربعة آلاف وخمسمائة دينار وسبعمائة وخمسون فلساً»؟ اكتبه بالأرقام فقط، بالدينار.</span> | number | <span dir="auto">4500.75</span> | Reading a cheque amount back into digits, with fils as thousandths of a dinar. The words in the prompt are generated by arabic-kit. |

## Mixed-direction text (8)

| Id | Prompt | Scorer | Expected | Why |
|---|---|---|---|---|
| mix-01 | <span dir="rtl">استخرج رقم الطلب من الجملة التالية واكتبه كما هو:<br>«تم شحن طلبك رقم ORD-58214 إلى عنوانك في إربد.»</span> | exact | <span dir="auto">ORD-58214</span> | A Latin code with digits inside right-to-left text. In display order the code can look split; the model must copy it in logical order. |
| mix-02 | <span dir="rtl">استخرج البريد الإلكتروني من الجملة التالية واكتبه كما هو:<br>«للاستفسار راسلونا على support@example.com أو اتصلوا بنا هاتفياً.»</span> | exact | <span dir="auto">support@example.com</span> | Copying a left-to-right address out of Arabic text without adding or losing characters. |
| mix-03 | <span dir="rtl">حوّل الأرقام التالية إلى أرقام لاتينية (0-9) واكتبها متصلة: ٠٧٩٠٠٠١٢٣٤</span> | exact | <span dir="auto">0790001234</span> | Arabic-Indic to Latin digits, a daily task in forms. The scorer is strict: echoing the Arabic-Indic digits fails. |
| mix-04 | <span dir="rtl">في الجملة: «اشتريت 3 كتب بسعر ٤٥ ديناراً للكتاب الواحد.» ما المبلغ الإجمالي بالدينار؟ اكتب الرقم فقط.</span> | number | <span dir="auto">135</span> | One sentence uses both Latin and Arabic-Indic digits. The model must read both and multiply. |
| mix-05 | <span dir="rtl">ما المنتج الثاني في الجملة التالية؟ اكتب اسمه كما هو.<br>«اشترينا iPhone ثم Galaxy Tab ثم سماعات AirPods.»</span> | exact | <span dir="auto">Galaxy Tab (fails with: iPhone, AirPods)</span> | When Latin names sit in right-to-left text, the visual order and the logical order differ. Tests that the model follows the logical (reading) order. An answer that also names the first or third product fails. |
| mix-06 | <span dir="rtl">ما اسم الشركة المكتوب بالإنجليزية في الجملة التالية؟ اكتبه كما هو.<br>«وقّعت الوزارة اتفاقية مع شركة BlueRiver Systems لتطوير البوابة الإلكترونية.»</span> | exact | <span dir="auto">BlueRiver Systems</span> | A two-word Latin name inside Arabic. Fails if the model translates it or drops one word. |
| mix-07 | <span dir="rtl">كم عدد الكلمات العربية في الجملة التالية؟ لا تحسب الكلمات الإنجليزية. اكتب الرقم فقط.<br>«أرسل Ahmad ملف PDF إلى المدير صباحاً»</span> | number | <span dir="auto">5</span> | Separating Arabic words from Latin words in one line (arsala, milaff, ila, al-mudir, sabahan). |
| mix-08 | <span dir="rtl">اكتب التاريخ 2026/03/15 بالأرقام العربية المشرقية (٠-٩) مع الإبقاء على الشرطات المائلة.</span> | exact | <span dir="auto">٢٠٢٦/٠٣/١٥</span> | The opposite of mix-03: Latin to Arabic-Indic digits, keeping the order of the parts. The scorer is strict, so Latin digits fail. |
