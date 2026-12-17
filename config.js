/* إعدادات الموقع — الملف الوحيد اللي بيتعدل عشان تشغيل الإعلانات والمتابعة */
window.ATHKAR_CONFIG = {
  /* شغّل الإعلانات: true = يظهر مكان الإعلان في الرئيسية. سيبها false لحد ما نحدد الشبكة ونفعّلها. */
  adsEnabled: false,

  /* رابط خدمة المتابعة (Cloudflare Worker). فاضي = مفيش أي إرسال خالص.
     مثال: 'https://athkar-tracker.<account>.workers.dev' */
  trackerEndpoint: 'https://athkar-tracker.maat-legal.workers.dev'
};
