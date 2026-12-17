/* Bilingual strings: English and Arabic. Every visible string goes through TS.t(). */
(function () {
  var DICT = {
    en: {
  "app.name": "Tour Studio",
  "app.tagline": "Turn renders into a walkthrough link",
  "c.help": "Help",
  "c.mytours": "My tours",
  "c.signout": "Sign out",
  "c.company": "Company",
  "c.copy": "Copy",
  "c.cancel": "Cancel",
  "c.save": "Save changes",
  "c.delete": "Delete",
  "c.close": "Close",
  "c.done": "Done",
  "c.open": "Open",
  "c.edit": "Edit",
  "c.refresh": "Refresh",
  "c.tryagain": "Try again",
  "c.backrooms": "Rooms",
  "c.loading": "Loading…",
  "c.newtour": "New tour",
  "c.duplicate": "Duplicate",
  "c.copylink": "Copy link",
  "st.tourname": "Tour name",
  "st.tourname_ph": "e.g. Apartment 4B, New Cairo",
  "st.add": "Add 360 photos",
  "st.add_sub": "Tap to pick your renders. One photo per room. Each photo must be twice as wide as tall (2:1).",
  "st.rooms": "Rooms",
  "st.addmore": "Add photos",
  "st.empty": "No rooms yet. Add your 360 renders above and each one becomes a room.",
  "st.link": "Link the tour",
  "st.keep_linking": "Keep linking doorways",
  "st.publish": "Publish tour",
  "st.hint_noroom": "Add at least one room to publish.",
  "st.hint_published": "Published. Publish again to update the same link.",
  "st.hint_linked": "{linked} of {n} rooms linked. Link the doorways first, then publish.",
  "st.hint_ready_one": "1 room ready. Publishing uploads the photo and gives you a link.",
  "st.hint_ready_two": "{n} rooms ready. Publishing uploads the photos and gives you a link.",
  "st.hint_ready_many": "{n} rooms ready. Publishing uploads the photos and gives you a link.",
  "st.foot": "Free hosting, no account for whoever opens the link.",
  "ed.back": "Rooms",
  "ed.doorways": "Doorways",
  "ed.hint": "Tap a doorway in the photo to link it to another room",
  "ed.hint_next": "Tap the next doorway in this photo",
  "hs.link": "Link this doorway",
  "hs.edit": "Edit this doorway",
  "hs.goto": "Goes to",
  "hs.label": "Label on the marker",
  "hs.label_ph": "Living room",
  "hs.add": "Add doorway",
  "hs.save": "Save doorway",
  "hs.delete": "Delete this doorway",
  "nx.saved": "Doorway saved",
  "nx.saved_to": "Doorway to {room} saved",
  "nx.more": "Another door here",
  "nx.next": "Next room",
  "nx.skip": "Skip this room",
  "nx.finish": "Finish and publish",
  "ls.title": "Doorways in this room",
  "ls.none": "None yet. Tap a doorway in the photo to add one.",
  "ls.setview": "Start this room facing where I'm looking",
  "ls.close": "Close",
  "pub.publishing": "Publishing…",
  "pub.uploading": "Uploading photos",
  "pub.uploading_one": "Uploading {room} ({i} of {n})",
  "pub.saving": "Saving the tour",
  "pub.live": "Your tour is live",
  "pub.live_hint": "Send this link to your client. It works in any browser, on a phone or on a Quest.",
  "pub.opentour": "Open tour",
  "pub.failed": "Publishing failed",
  "pub.check": "Check before sending:",
  "pub.default_title": "360 walkthrough",
  "start.title": "Where does the walk start?",
  "start.hint": "Usually the entrance. After that I take you door by door through the flat and ask where each one leads.",
  "start.go": "Continue",
  "help.title": "How this works",
  "help.s1": "Add your 360 photos. One photo per room, exported as a 2:1 equirectangular image (jpg or png). The file name becomes the room name.",
  "help.s2": "Link the doorways. Open a room, tap a doorway in the photo, and pick which room it leads to. Repeat for each doorway, both ways round.",
  "help.s3": "Publish. You get one link. Send it to your client: they walk the flat room to room in the browser, or open the same link on a Quest to stand inside it.",
  "help.hint": "Your work is saved on this device as you go, so you can close the tab and come back before publishing.",
  "help.close": "Got it",
  "v.title": "Walkthrough",
  "v.loading": "Loading",
  "v.loading_room": "Loading {room}",
  "v.loading_tour": "Loading tour",
  "v.enter_vr": "Enter VR",
  "v.exit_vr": "Exit VR",
  "v.no_headset": "No headset",
  "v.start": "Start walkthrough",
  "v.fineprint": "On a Meta Quest, open this same link and tap Enter VR.",
  "v.sub": "{n} rooms. Drag to look around, tap a doorway to move to the next room.",
  "v.sub_rooms": "This walkthrough covers the {list}. Drag to look around, tap a doorway to move to the next room.",
  "v.map": "Map",
  "v.map_here": "You are in {room}",
  "v.map_hint": "Tap a room to jump to it.",
  "v.contact": "Talk to {brand}",
  "v.sub1": "1 room. Drag to look around.",
  "v.unavailable": "This tour link is not available",
  "v.unavailable_text": "The tour may have been removed, or the link is incomplete.",
  "v.no_storage": "This build of the tour app has no storage configured.",
  "v.no_rooms": "This tour has no rooms yet.",
  "v.failed": "The tour could not be loaded.",
  "v.start_toast": "Drag to look around. Tap a doorway to move on.",
  "v.no_vr_toast": "This device has no headset connected, so it stays a 360 walkthrough. On a Meta Quest, open this same link and tap Enter VR.",
  "v.entering": "Entering VR",
  "v.vr_failed": "Could not start VR on this device.",
  "t.add_two": "Add at least two rooms first: a doorway has to lead somewhere.",
  "t.add_another": "Add another room first: a doorway has to lead somewhere.",
  "t.doorway_saved": "Doorway saved",
  "t.doorway_deleted": "Doorway deleted",
  "t.room_facing": "This room will open facing here",
  "t.link_copied": "Link copied",
  "t.copy_manual": "Long-press the link to copy it",
  "t.resumed": "Picked up where you left off",
  "t.editing": "Editing this tour. Publish again to update the same link.",
  "t.not_found": "That tour could not be found",
  "t.viewer_failed": "The 360 viewer could not start.",
  "t.confirm_room": "Delete {room}?",
  "e.not_image": "That is not an image file. Use a jpg or png.",
  "e.ratio": "It is {w}×{h} ({r}:1). A 360 photo has to be 2:1, exactly twice as wide as tall.",
  "e.small": "It is only {w}px wide. Export the panorama at 2048px or wider so it looks sharp.",
  "e.process": "Could not process that image.",
  "e.no_storage": "Storage is not set up in this build, so publishing cannot work yet.",
  "e.disabled": "This company account is disabled, so publishing is switched off.",
  "e.publish_failed": "Something went wrong while publishing.",
  "e.start_failed": "Could not start publishing.",
  "d.plan": "{plan} · {tours} · {rooms}",
  "d.usage_full": "Your plan is full ({n} tour). Delete a tour, or ask the operator to raise the plan.",
  "d.usage_full_pl": "Your plan is full ({n} tours). Delete a tour, or ask the operator to raise the plan.",
  "d.disabled_hint": "This account is disabled, so publishing is switched off. Contact the operator.",
  "d.no_credit": "No tour credits left. Ask the operator to add one.",
  "d.private": "Draft photos stay on this device until you press Publish. Once uploaded, anyone with a direct image link can open it, even if publishing fails or you hide the tour.",
  "d.tours": "Tours",
  "d.no_tours": "No tours yet. Tap New tour to build your first one.",
  "d.rooms_one": "{n} room · {state}",
  "d.rooms_many": "{n} rooms · {state}",
  "d.published": "Published",
  "d.hidden": "Hidden",
  "d.hide": "Hide",
  "d.publish": "Publish",
  "d.setup_title": "Set up your company",
  "d.edit_title": "Company details",
  "d.setup_hint": "This is what your client sees on the tour link: your name and logo instead of ours.",
  "d.name": "Company name",
  "d.name_ph": "e.g. Raif Interiors",
  "d.slug": "Link name",
  "d.slug_hint": "Your links will read …?c={slug}&t=ab12cd34",
  "d.logo": "Logo (png, jpg or svg)",
  "d.create": "Create my account",
  "d.saved": "Saved",
  "d.could_not_load": "Could not load your account",
  "d.err_name": "Give your company a name.",
  "d.err_slug": "Pick a link name.",
  "d.link_copied": "Link copied",
  "d.duplicated": "Duplicated",
  "d.deleted": "Deleted",
  "d.confirm_delete": "Delete \"{title}\"? The link stops working.",
  "d.confirm_delete_t": "Delete this tour? The link stops working.",
  "d.hidden_toast": "Hidden from clients",
  "d.published_toast": "Published",
  "l.signin": "Sign in",
  "l.create": "Create account",
  "l.email": "Email",
  "l.password": "Password",
  "l.email_ph": "you@company.com",
  "l.password_ph": "At least 6 characters",
  "l.submit_in": "Sign in",
  "l.submit_up": "Create my account",
  "l.note_in": "One account per company. Your tours, your logo, your link.",
  "l.note_up": "Pick a password of at least 6 characters. You can set your company name and logo next.",
  "l.tagline": "360 walkthroughs for interior companies",
  "l.back": "Back to the studio",
  "l.err_required": "Email and password are both needed.",
  "l.err_confirm": "Account created. Check your email to confirm it, then sign in.",
  "l.err_generic": "That did not work. Try again.",
  "l.busy_in": "Signing in…",
  "l.busy_up": "Creating…",
  "a.title": "Companies",
  "a.operator": "Operator view",
  "a.loading": "Loading…",
  "a.not_allowed": "This screen is for the platform operator only.",
  "a.unavailable": "Not available on this account.",
  "a.summary_one": "{n} company · {tours} · {mb} stored",
  "a.summary_many": "{n} companies · {tours} · {mb} stored",
  "a.joined": "joined {date}",
  "a.tours_btn": "Tours ({n})",
  "a.disable": "Disable",
  "a.enable": "Enable",
  "a.credit": "+1 credit",
  "a.no_tours": "No tours yet.",
  "a.rooms": "{n} rooms",
  "a.tours_one": "{n} tour",
  "a.tours_many": "{n} tours",
  "a.confirm_disable": "Disable {name}? Their tours stop serving and they cannot publish.",
  "a.plan_set": "{name} is on {plan}",
  "a.status_set": "{name} is {status}",
  "a.credit_added": "Credit added",
  "a.err": "Admin request failed",
  "plan.free": "Free",
  "plan.starter": "Starter",
  "plan.pro": "Pro",
  "plan.agency": "Agency",
  "plan.pay": "Pay per tour"
},
    ar: {
  "app.name": "تور ستوديو",
  "app.tagline": "حوّل الرندرات إلى لينك جولة",
  "c.help": "مساعدة",
  "c.mytours": "جولاتي",
  "c.signout": "خروج",
  "c.company": "الشركة",
  "c.copy": "نسخ",
  "c.cancel": "إلغاء",
  "c.save": "حفظ التغييرات",
  "c.delete": "حذف",
  "c.close": "إغلاق",
  "c.done": "تم",
  "c.open": "فتح",
  "c.edit": "تعديل",
  "c.refresh": "تحديث",
  "c.tryagain": "حاول تاني",
  "c.backrooms": "الأوض",
  "c.loading": "بنحمّل…",
  "c.newtour": "جولة جديدة",
  "c.duplicate": "نسخة",
  "c.copylink": "انسخ اللينك",
  "st.tourname": "اسم الجولة",
  "st.tourname_ph": "مثال: شقة 4ب، القاهرة الجديدة",
  "st.add": "أضف صور 360",
  "st.add_sub": "اضغط واختار الرندرات. صورة لكل أوضة، وكل صورة لازم تكون عرضها ضعف طولها (2:1).",
  "st.rooms": "الأوض",
  "st.addmore": "أضف صور",
  "st.empty": "مفيش أوض لسه. ارفع رندرات 360 فوق، وكل صورة تبقى أوضة.",
  "st.link": "اربط الجولة",
  "st.keep_linking": "كمّل ربط الأبواب",
  "st.publish": "انشر الجولة",
  "st.hint_noroom": "ضيف أوضة واحدة على الأقل عشان تنشر.",
  "st.hint_published": "منشورة. لو نشرت تاني هتحدّث نفس اللينك.",
  "st.hint_linked": "{linked} من {n} أوض متوصلين. اربط الأبواب الأول وبعدين انشر.",
  "st.hint_ready_one": "غرفة واحدة جاهزة. النشر بيرفع الصورة وبيديك لينك.",
  "st.hint_ready_two": "أوضتين جاهزتين. النشر بيرفع الصور وبيديك لينك.",
  "st.hint_ready_many": "{n} أوض جاهزة. النشر بيرفع الصور وبيديك لينك.",
  "st.foot": "استضافة مجانية، واللي يفتح اللينك مش محتاج حساب.",
  "ed.back": "الأوض",
  "ed.doorways": "الأبواب",
  "ed.hint": "اضغط على باب في الصورة عشان توصله بأوضة تانية",
  "ed.hint_next": "اضغط على الباب اللي بعده في الصورة",
  "hs.link": "اربط الباب ده",
  "hs.edit": "عدّل الباب ده",
  "hs.goto": "يوصل لـ",
  "hs.label": "النص على العلامة",
  "hs.label_ph": "أوضة معيشة",
  "hs.add": "ضيف الباب",
  "hs.save": "احفظ الباب",
  "hs.delete": "احذف الباب ده",
  "nx.saved": "تم حفظ الباب",
  "nx.saved_to": "تم حفظ باب بيوصل لـ {room}",
  "nx.more": "باب تاني هنا",
  "nx.next": "الأوضة اللي بعدها",
  "nx.skip": "تخطى الأوضة دي",
  "nx.finish": "خلّص وانشر",
  "ls.title": "الأبواب في الأوضة دي",
  "ls.none": "مفيش لسه. اضغط على باب في الصورة عشان تضيفه.",
  "ls.setview": "خلّي الأوضة تبدأ في اتجاه نظري",
  "ls.close": "إغلاق",
  "pub.publishing": "جاري النشر…",
  "pub.uploading": "بنرفع الصور",
  "pub.uploading_one": "بنرفع {room} ({i} من {n})",
  "pub.saving": "بنحفظ الجولة",
  "pub.live": "جولتك بقت لايف",
  "pub.live_hint": "ابعت اللينك ده للعميل. بيفتح على أي متصفح، على الموبايل أو على الكويست.",
  "pub.opentour": "افتح الجولة",
  "pub.failed": "النشر فشل",
  "pub.check": "راجع قبل ما تبعت:",
  "pub.default_title": "جولة 360",
  "start.title": "الجولة تبدأ منين؟",
  "start.hint": "عادةً من المدخل. وبعد كده باخدك باب باب في الشقة وأسألك كل باب يوصل فين.",
  "start.go": "كمّل",
  "help.title": "إزاي بيشتغل",
  "help.s1": "ضيف صور 360. صورة لكل أوضة، مصدّرة equirectangular بنسبة 2:1 (jpg أو png). اسم الملف بيبقى اسم الأوضة.",
  "help.s2": "اربط الأبواب. افتح أوضة، اضغط على باب في الصورة، واختار الأوضة اللي بيوصلها. كرّر لكل باب في الاتجاهين.",
  "help.s3": "انشر. بتاخد لينك واحد. ابعته للعميل: يمشي الشقة أوضة أوضة من المتصفح، أو يفتح نفس اللينك على الكويست ويبقى واقف جوه.",
  "help.hint": "شغلك بيتحفظ على الجهاز أول بأول، فتقدر تقفل التاب وترجع قبل النشر.",
  "help.close": "تمام",
  "v.title": "جولة",
  "v.loading": "بنحمّل",
  "v.loading_room": "بنحمّل {room}",
  "v.loading_tour": "بنحمّل الجولة",
  "v.enter_vr": "ادخل VR",
  "v.exit_vr": "اخرج من VR",
  "v.no_headset": "مفيش هيدست",
  "v.start": "ابدأ الجولة",
  "v.fineprint": "على ميتا كويست، افتح نفس اللينك واضغط ادخل VR.",
  "v.sub": "{n} أوض. اسحب عشان تبص حوالين، واضغط على باب عشان تروح للأوضة اللي بعدها.",
  "v.sub_rooms": "الجولة دي بتغطي {list}. اسحب عشان تبص حوالين، واضغط على باب عشان تروح للأوضة اللي بعدها.",
  "v.map": "الخريطة",
  "v.map_here": "انت في {room}",
  "v.map_hint": "اضغط على أوضة عشان تروحلها.",
  "v.contact": "كلم {brand}",
  "v.sub1": "أوضة واحدة. اسحب عشان تبص حوالين.",
  "v.unavailable": "لينك الجولة ده مش متاح",
  "v.unavailable_text": "ممكن الجولة اتشالت، أو اللينك ناقص.",
  "v.no_storage": "النسخة دي من التطبيق مش متظبطة على التخزين.",
  "v.no_rooms": "الجولة دي مفيش فيها أوض لسه.",
  "v.failed": "الجولة مش عارفة تتحمّل.",
  "v.start_toast": "اسحب عشان تبص حوالين. اضغط على باب عشان تكمل.",
  "v.no_vr_toast": "الجهاز ده مش موصول بهيدست، فهيفضل جولة 360. على ميتا كويست، افتح نفس اللينك واضغط ادخل VR.",
  "v.entering": "بندخل VR",
  "v.vr_failed": "مش عارف أشغّل VR على الجهاز ده.",
  "t.add_two": "ضيف أوضتين على الأقل الأول: الباب لازم يوصل لحاجة.",
  "t.add_another": "ضيف أوضة تانية الأول: الباب لازم يوصل لحاجة.",
  "t.doorway_saved": "تم حفظ الباب",
  "t.doorway_deleted": "تم حذف الباب",
  "t.room_facing": "الأوضة هتفتح في الاتجاه ده",
  "t.link_copied": "تم نسخ اللينك",
  "t.copy_manual": "اضغط مطول على اللينك عشان تنسخه",
  "t.resumed": "كملنا من حيث ما وقفت",
  "t.editing": "بتعدّل الجولة دي. انشر تاني عشان تحدّث نفس اللينك.",
  "t.not_found": "الجولة دي مش موجودة",
  "t.viewer_failed": "عارض 360 مش عارف يبدأ.",
  "t.confirm_room": "تحذف {room}؟",
  "e.not_image": "ده مش ملف صورة. استخدم jpg أو png.",
  "e.ratio": "مقاسها {w}×{h} ({r}:1). صورة 360 لازم تكون 2:1، عرضها ضعف طولها بالظبط.",
  "e.small": "عرضها {w} بكسل بس. صدّر البانوراما 2048 بكسل أو أكتر عشان تبان حادة.",
  "e.process": "مش عارف أعالج الصورة دي.",
  "e.no_storage": "التخزين مش متظبط في النسخة دي، فالنشر مش شغال.",
  "e.disabled": "حساب الشركة ده موقوف، فالنشر متقفل.",
  "e.publish_failed": "حصلت مشكلة وأنت بتنشر.",
  "e.start_failed": "مش عارف أبدأ النشر.",
  "d.plan": "{plan} · {tours} · {rooms}",
  "d.usage_full": "وصلت للحد الأقصى للجولات في باقتك. احذف جولة أو اطلب من المشغّل يغيّر الباقة.",
  "d.usage_full_pl": "وصلت للحد الأقصى للجولات في باقتك. احذف جولة أو اطلب من المشغّل يغيّر الباقة.",
  "d.disabled_hint": "الحساب ده موقوف، فالنشر متقفل. كلّم المشغّل.",
  "d.no_credit": "مفيش رصيد جولات. اطلب من المشغّل يضيف واحدة.",
  "d.private": "صور المسودة بتفضل على الجهاز ده لحد ما تضغط «انشر». بعد الرفع، أي حد معاه لينك الصورة يقدر يفتحها، حتى لو النشر فشل أو خفيت الجولة.",
  "d.tours": "الجولات",
  "d.no_tours": "مفيش جولات لسه. اضغط جولة جديدة وابني أول واحدة.",
  "d.rooms_one": "أوضة واحدة · {state}",
  "d.rooms_many": "الأوض: {n} · {state}",
  "d.published": "منشورة",
  "d.hidden": "مخفية",
  "d.hide": "اخفي",
  "d.publish": "انشر",
  "d.setup_title": "ظبّط شركتك",
  "d.edit_title": "بيانات الشركة",
  "d.setup_hint": "ده اللي العميل بيشوفه على لينك الجولة: اسمك ولوجوك بدل بتاعنا.",
  "d.name": "اسم الشركة",
  "d.name_ph": "مثال: ريف للتشطيبات",
  "d.slug": "اسم اللينك",
  "d.slug_hint": "لينكاتك هتبقى …?c={slug}&t=ab12cd34",
  "d.logo": "اللوجو (png أو jpg أو svg)",
  "d.create": "اعمل حسابي",
  "d.saved": "تم الحفظ",
  "d.could_not_load": "مش عارف أحمّل حسابك",
  "d.err_name": "اكتب اسم شركتك.",
  "d.err_slug": "اختار اسم لينك.",
  "d.link_copied": "تم نسخ اللينك",
  "d.duplicated": "اتعملت نسخة",
  "d.deleted": "اتحذفت",
  "d.confirm_delete": "تحذف \"{title}\"؟ اللينك هيقف.",
  "d.confirm_delete_t": "تحذف الجولة دي؟ اللينك هيقف.",
  "d.hidden_toast": "اتخفت من العملاء",
  "d.published_toast": "اتنشرت",
  "l.signin": "تسجيل الدخول",
  "l.create": "حساب جديد",
  "l.email": "الإيميل",
  "l.password": "الباسورد",
  "l.email_ph": "you@company.com",
  "l.password_ph": "6 حروف على الأقل",
  "l.submit_in": "تسجيل الدخول",
  "l.submit_up": "اعمل حسابي",
  "l.note_in": "حساب واحد لكل شركة. جولاتك، لوجوك، لينكك.",
  "l.note_up": "اختار باسورد 6 حروف على الأقل. وبعدها تظبط اسم الشركة واللوجو.",
  "l.tagline": "جولات 360 لشركات التشطيبات والديكور",
  "l.back": "رجوع للاستوديو",
  "l.err_required": "الإيميل والباسورد مطلوبين.",
  "l.err_confirm": "الحساب اتعمل. راجع إيميلك وأكّده، وبعدها سجّل الدخول.",
  "l.err_generic": "مش نافع. جرّب تاني.",
  "l.busy_in": "بنسجّل…",
  "l.busy_up": "بنعمل الحساب…",
  "a.title": "الشركات",
  "a.operator": "شاشة المشغّل",
  "a.loading": "بنحمّل…",
  "a.not_allowed": "الشاشة دي للمشغّل بس.",
  "a.unavailable": "مش متاحة على الحساب ده.",
  "a.summary_one": "شركة واحدة · {tours} · المساحة: ⁦{mb}⁩",
  "a.summary_many": "الشركات: {n} · {tours} · المساحة: ⁦{mb}⁩",
  "a.joined": "انضمت {date}",
  "a.tours_btn": "الجولات: {n}",
  "a.disable": "إيقاف",
  "a.enable": "تشغيل",
  "a.credit": "ضيف رصيد جولة",
  "a.no_tours": "مفيش جولات.",
  "a.rooms": "الأوض: {n}",
  "a.tours_one": "جولة واحدة",
  "a.tours_many": "الجولات: {n}",
  "a.confirm_disable": "توقف {name}؟ جولاتهم هتقف ومش هيقدروا ينشروا.",
  "a.plan_set": "{name} بقت على {plan}",
  "a.status_set": "{name} بقت {status}",
  "a.credit_added": "الرصيد اتضاف",
  "a.err": "طلب المشغّل فشل",
  "plan.free": "مجاني",
  "plan.starter": "ستارتر",
  "plan.pro": "برو",
  "plan.agency": "وكالة",
  "plan.pay": "دفع لكل جولة"
}
  };

  Object.assign(DICT.en, {
    "doc.studio": "Tour Studio — 360 walkthroughs",
    "doc.viewer": "Walkthrough",
    "doc.dash": "Your tours — Tour Studio",
    "doc.login": "Sign in — Tour Studio",
    "doc.admin": "Companies — Tour Studio admin",
    "st.doorways_one": "{n} doorway", "st.doorways_many": "{n} doorways",
    "st.no_doorways": "No doorways yet", "st.room_word": "Room",
    "ed.room_of": "Room {i} of {n}",
    "ed.hint_wizard": "Tap the doorway in this photo that leads to another room",
    "ed.hint_more": "Tap another doorway to link it",
    "nx.ask": "Any more doorways out of {room}? If not, next is {next}.",
    "nx.done": "That is every room linked.", "nx.that_room": "that room",
    "hs.coords_edit": "Pointing at {yaw}° around, {pitch}° up.",
    "hs.coords_new": "Placed at {yaw}° around, {pitch}° up. Not right? Cancel and tap again.",
    "pub.ready": "Getting ready",
    "warn.no_back": "No way back from {to} to {from} yet.",
    "d.unlimited_tours": "unlimited tours", "d.tours_used": "{used} of {max} tours used",
    "d.unlimited_rooms": "unlimited rooms per tour", "d.rooms_per_tour": "{n} rooms per tour",
    "d.credits_one": "1 credit left", "d.credits_many": "{n} credits left", "d.account_disabled": "account disabled",
    "d.unlimited": "unlimited",
    "err.rls": "That tour link belongs to another account. Publish again and you get a fresh one.",
    "err.session": "You are signed out, or the session expired. Sign in again.",
    "err.plan_tours": "Your plan allows {n} tour. Delete one, or raise the plan.",
    "err.plan_tours_pl": "Your plan allows {n} tours. Delete one, or raise the plan.",
    "err.plan_rooms": "Your plan allows {n} rooms in one tour.",
    "err.credits": "No tour credits left on this account.",
    "err.company_off": "This company account is disabled. Contact the operator.",
    "err.nocompany": "Set up your company before publishing.",
    "err.dup": "That link name is already taken. Pick another one.",
    "err.upload": "Could not upload the photo",
    "err.save": "Could not save the tour",
    "err.load": "Could not load the tour",
    "err.tours": "Could not load your tours",
    "err.update": "Could not update the tour",
    "err.delete": "Could not delete the tour",
    "err.duplicate": "Could not duplicate the tour",
    "err.company_load": "Could not load your company",
    "err.company_save": "Could not save your company",
    "err.brand": "Could not load the company",
    "err.logo": "Could not upload the logo",
    "err.admin": "Admin request failed",
    "auth.invalid": "That email and password do not match an account.",
    "auth.exists": "That email already has an account. Sign in instead.",
    "auth.unconfirmed": "Check your inbox and confirm the email, then sign in.",
    "auth.short": "Use a password of at least 6 characters.",
    "auth.bademail": "That email address does not look valid.",
    "auth.rate": "Too many tries. Wait a minute and try again.",
    "auth.off": "New accounts are switched off right now.",
    "auth.failed": "Request failed ({status})"
  });
  Object.assign(DICT.ar, {
    "doc.studio": "تور ستوديو — جولات 360",
    "doc.viewer": "جولة",
    "doc.dash": "جولاتك — تور ستوديو",
    "doc.login": "تسجيل الدخول — تور ستوديو",
    "doc.admin": "الشركات — شاشة المشغّل",
    "st.doorways_one": "باب واحد", "st.doorways_many": "{n} أبواب",
    "st.no_doorways": "مفيش أبواب لسه", "st.room_word": "أوضة",
    "ed.room_of": "أوضة {i} من {n}",
    "ed.hint_wizard": "اضغط على الباب في الصورة اللي بيوصل لأوضة تانية",
    "ed.hint_more": "اضغط على باب تاني عشان توصله",
    "nx.ask": "في أبواب تانية خارجة من {room}؟ لو لأ، اللي بعدها {next}.",
    "nx.done": "كده كل الأوض متوصلة.", "nx.that_room": "الأوضة دي",
    "hs.coords_edit": "بيشاور على {yaw}° حوالين، و{pitch}° فوق.",
    "hs.coords_new": "اتحط على {yaw}° حوالين، و{pitch}° فوق. مش مظبوط؟ الغِ واضغط تاني.",
    "pub.ready": "بنجهّز",
    "warn.no_back": "مفيش طريق رجوع من {to} لـ {from} لسه.",
    "d.unlimited_tours": "جولات غير محدودة", "d.tours_used": "الجولات المستخدمة: {used} من أصل {max}",
    "d.unlimited_rooms": "أوض غير محدودة لكل جولة", "d.rooms_per_tour": "الحد لكل جولة: {n} غرفة",
    "d.credits_one": "فاضل رصيد واحد", "d.credits_many": "فاضل {n} رصيد", "d.account_disabled": "الحساب موقوف",
    "d.unlimited": "غير محدود",
    "err.rls": "الجولة دي تابعة لحساب تاني. انشر تاني وهتاخد لينك جديد.",
    "err.session": "أنت خارج الحساب أو الجلسة خلصت. سجّل الدخول تاني.",
    "err.plan_tours": "باقتك بتسمح بجولة واحدة. احذف جولة أو ارفع الباقة.",
    "err.plan_tours_pl": "باقتك بتسمح بـ {n} جولات. احذف جولة أو ارفع الباقة.",
    "err.plan_rooms": "باقتك بتسمح بـ {n} أوض في الجولة الواحدة.",
    "err.credits": "مفيش رصيد جولات في الحساب ده.",
    "err.company_off": "حساب الشركة ده موقوف. كلّم المشغّل.",
    "err.nocompany": "ظبّط شركتك قبل النشر.",
    "err.dup": "اسم اللينك ده محجوز. اختار واحد تاني.",
    "err.upload": "مش عارف أرفع الصورة",
    "err.save": "مش عارف أحفظ الجولة",
    "err.load": "مش عارف أحمّل الجولة",
    "err.tours": "مش عارف أحمّل جولاتك",
    "err.update": "مش عارف أحدّث الجولة",
    "err.delete": "مش عارف أحذف الجولة",
    "err.duplicate": "مش عارف أعمل نسخة",
    "err.company_load": "مش عارف أحمّل شركتك",
    "err.company_save": "مش عارف أحفظ شركتك",
    "err.brand": "مش عارف أحمّل بيانات الشركة",
    "err.logo": "مش عارف أرفع اللوجو",
    "err.admin": "طلب المشغّل فشل",
    "auth.invalid": "الإيميل والباسورد مش مطابقين لحساب.",
    "auth.exists": "الإيميل ده عنده حساب بالفعل. سجّل الدخول.",
    "auth.unconfirmed": "راجع إيميلك وأكّده وبعدها سجّل الدخول.",
    "auth.short": "استخدم باسورد 6 حروف على الأقل.",
    "auth.bademail": "الإيميل ده شكله مش صحيح.",
    "auth.rate": "محاولات كتير. استنى دقيقة وجرّب تاني.",
    "auth.off": "فتح الحسابات الجديدة متقفل دلوقتي.",
    "auth.failed": "الطلب فشل ({status})"
  });

  Object.assign(DICT.en, {
  "st.room_name": "Room name",
  "st.delete_room": "Delete {room}",
  "st.uploaded": "Added as \"{name}\"",
  "hs.pending": "New doorway",
  "hs.to": "To {room}",
  "hs.gone": "a deleted room",
  "hs.del_to": "Delete doorway to {room}",
  "warn.no_doors": "{room} has no doorways yet. Visitors can reach it from the room list.",
  "d.heading": "Your tours",
  "d.untitled": "Untitled tour",
  "d.logo_alt": "Company logo",
  "a.no_companies": "No companies yet.",
  "a.plan_for": "Plan for {name}",
  "a.active": "Active",
  "a.disabled": "Disabled",
  "c.error": "Something went wrong. Try again.",
  "err.denied": "This screen is for the platform operator only.",
  "d.copy_title": "{title} copy",
  "hs.fallback": "Next room",
  "c.choose_file": "Choose logo",
  "c.no_file": "No file selected"
});
  Object.assign(DICT.ar, {
  "st.room_name": "اسم الأوضة",
  "st.delete_room": "احذف {room}",
  "st.uploaded": "اتضافت باسم «{name}»",
  "hs.pending": "باب جديد",
  "hs.to": "إلى {room}",
  "hs.gone": "أوضة اتحذفت",
  "hs.del_to": "احذف الباب اللي بيوصل إلى {room}",
  "warn.no_doors": "{room} مفيهاش أبواب لسه. الزوار يقدروا يدخلوها من قائمة الأوض.",
  "d.heading": "جولاتك",
  "d.untitled": "جولة من غير اسم",
  "d.logo_alt": "لوجو الشركة",
  "a.no_companies": "مفيش شركات لسه.",
  "a.plan_for": "باقة {name}",
  "a.active": "شغّالة",
  "a.disabled": "موقوفة",
  "c.error": "حصلت مشكلة. جرّب تاني.",
  "err.denied": "الشاشة دي للمشغّل بس.",
  "d.copy_title": "نسخة من {title}",
  "hs.fallback": "الأوضة اللي بعدها",
  "c.choose_file": "اختار اللوجو",
  "c.no_file": "مفيش ملف مختار"
});

  /* the first-run path: name the room, then tap the doorways */
  Object.assign(DICT.en, {
    "ed.name_label": "Room name",
    "hs.pick_title": "Where does this door lead?",
    "hs.pick_more": "Label and details",
    "t.guided": "Type the room's name, then tap a doorway in the photo.",
    "t.publishing_wait": "Still publishing. Give it a moment.",
    "t.label_discard": "Leave without saving this doorway?"
  });
  Object.assign(DICT.ar, {
    "ed.name_label": "اسم الأوضة",
    "hs.pick_title": "الباب ده يوصل فين؟",
    "hs.pick_more": "علامة وتفاصيل",
    "t.guided": "اكتب اسم الأوضة، وبعدين اضغط على الباب في الصورة.",
    "t.publishing_wait": "لسه بينشر. استنى ثانية.",
    "t.label_discard": "تسيب الباب ده من غير ما تحفظ؟"
  });
  Object.assign(DICT.en, {
  "invite.doc": "Accept your invitation | Tour Studio",
  "invite.heading": "Accept your invitation",
  "invite.password": "New password",
  "invite.minimum": "Use at least 12 characters.",
  "invite.set": "Set my password",
  "invite.check": "Checking your invitation…",
  "invite.ready": "Choose a password for Tour Studio. This does not change your email password.",
  "invite.busy": "Saving your password…",
  "invite.invalid": "This invitation is missing, expired, or already used. If you have already set your password, sign in. Otherwise, ask for a new invitation.",
  "invite.failed": "The password was not saved. Try a different password or try again in a moment.",
  "invite.success": "Password saved. You can now sign in. Admin opens once your access has been enabled."
});
  Object.assign(DICT.ar, {
  "invite.doc": "اقبل الدعوة | تور ستوديو",
  "invite.heading": "اقبل الدعوة",
  "invite.password": "كلمة المرور الجديدة",
  "invite.minimum": "استخدم 12 حرف أو أكتر.",
  "invite.set": "احفظ كلمة المرور",
  "invite.check": "بنتأكد من الدعوة…",
  "invite.ready": "اختار كلمة مرور لتور ستوديو. ده مش هيغيّر كلمة مرور الإيميل.",
  "invite.busy": "بنحفظ كلمة المرور…",
  "invite.invalid": "الدعوة ناقصة، انتهت أو اتستخدمت. لو ظبطت كلمة المرور، سجّل الدخول. غير كده، اطلب دعوة جديدة.",
  "invite.failed": "كلمة المرور متحفظتش. جرّب كلمة مرور تانية أو حاول كمان شوية.",
  "invite.success": "تم حفظ كلمة المرور. دلوقتي تقدر تسجّل الدخول. شاشة الإدارة هتفتح بعد تفعيل صلاحيتك."
});
  Object.assign(DICT.en, {
  "l.google": "Continue with Google",
  "l.google_busy": "Taking you to Google…",
  "l.or": "or",
  "auth.google": "Google sign-in did not finish. Try again, or use your email and password."
});
  Object.assign(DICT.ar, {
  "l.google": "كمّل بحساب جوجل",
  "l.google_busy": "بنوديك على جوجل…",
  "l.or": "أو",
  "auth.google": "الدخول بجوجل مكمّلش. جرّب تاني، أو استخدم إيميلك والباسورد."
});
  Object.assign(DICT.en, {
  "st.editing": "Editing"
});
  Object.assign(DICT.ar, {
  "st.editing": "بتعدّل"
});
  var KEY = 'ts.lang';
  var missing = [];

  /* The marketing site keeps the visitor's language under owstour-lang on the
     same origin, and the studio's own switch writes both keys. So the site's key
     is read first: a language picked on the site opens the studio in it, and a
     language picked here carries back out. */
  function stored() {
    try {
      var site = localStorage.getItem('owstour-lang');
      if (site === 'ar' || site === 'en') return site;
      return localStorage.getItem(KEY);
    } catch (e) { return null; }
  }

  /* A link can carry the language too (?lang=ar): the site hands it over that
     way, so a visitor who read the site in Arabic does not land on an English
     page, and a link keeps the language even on a device with nothing stored. */
  function urlLang() {
    try {
      var v = new URLSearchParams(location.search).get('lang');
      return v === 'ar' || v === 'en' ? v : null;
    } catch (e) { return null; }
  }

  var carried = urlLang();
  var lang = carried || (stored() === 'ar' ? 'ar' : 'en');
  if (carried) {
    try { localStorage.setItem(KEY, carried); localStorage.setItem('owstour-lang', carried); } catch (e) {}
  }

  function t(key, vars) {
    var table = DICT[lang] || DICT.en;
    var s = table[key];
    if (s === undefined) s = DICT.en[key];
    if (s === undefined) { if (missing.indexOf(key) === -1) missing.push(key); s = key; }
    if (vars) {
      s = s.replace(/\{(\w+)\}/g, function (m, name) {
        var value = vars[name];
        if (value === undefined) return m;
        return lang === 'ar' && typeof value === 'number' ? value.toLocaleString('ar-EG') : String(value);
      });
    }
    return s;
  }

  function apply() {
    var html = document.documentElement;
    html.lang = lang;
    html.dir = lang === 'ar' ? 'rtl' : 'ltr';
    if (document.body) document.body.classList.toggle('rtl', lang === 'ar');

    TS.$$('[data-t]').forEach(function (el) {
      var key = el.getAttribute('data-t');
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.value = t(key);
      else el.textContent = t(key);
    });
    TS.$$('[data-t-ph]').forEach(function (el) { el.setAttribute('placeholder', t(el.getAttribute('data-t-ph'))); });
    TS.$$('[data-t-aria]').forEach(function (el) { el.setAttribute('aria-label', t(el.getAttribute('data-t-aria'))); });
    TS.$$('[data-t-title]').forEach(function (el) { el.setAttribute('title', t(el.getAttribute('data-t-title'))); });
    if (document.body && document.body.getAttribute('data-t-doc')) {
      document.title = t(document.body.getAttribute('data-t-doc'));
    }
    renderToggles();
  }

  function renderToggles() {
    TS.$$('[data-lang-toggle]').forEach(function (host) {
      host.innerHTML = '';
      host.classList.add('lang-toggle');
      ['en', 'ar'].forEach(function (code) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'lang-btn' + (code === lang ? ' on' : '');
        b.textContent = code === 'en' ? 'EN' : 'AR';
        b.dataset.language = code;
        b.lang = code;
        b.setAttribute('aria-pressed', code === lang ? 'true' : 'false');
        b.setAttribute('aria-label', code === 'en' ? 'English' : (lang === 'en' ? 'Arabic' : 'العربية'));
        b.addEventListener('click', function () { set(code); });
        host.appendChild(b);
      });
    });
  }

  function set(code, opts) {
    lang = code === 'ar' ? 'ar' : 'en';
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    /* the site keeps its own key on the same origin: write it too, so a language
       picked inside the studio carries to the marketing site and back */
    try { localStorage.setItem('owstour-lang', lang); } catch (e) {}
    apply();
    if (!opts || !opts.silent) {
      try { document.dispatchEvent(new CustomEvent('ts:lang', { detail: { lang: lang } })); } catch (e) {}
    }
  }

  TS.t = t;
  TS.userError = function (err, fallback) { return err && err.localized ? err.message : t(fallback || 'c.error'); };
  TS.i18n = {
    t: t,
    lang: function () { return lang; },
    isRTL: function () { return lang === 'ar'; },
    set: set,
    apply: apply,
    missing: function () { return missing.slice(); },
    adopt: function (code) { if (code === 'ar' || code === 'en') { lang = code; try { localStorage.setItem(KEY, lang); } catch (e) {} } }
  };
})();
