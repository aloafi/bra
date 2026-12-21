export const MODES = [
  { id: 'order', e: '🔁', name: 'لفّة بالترتيب', desc: 'كل واحد يسأل اللي بعده بالدور' },
  { id: 'chain', e: '🔗', name: 'اللي ينسأل يسأل', desc: 'المسؤول يصير السائل ويختار مين يسأل' },
  { id: 'random', e: '🎲', name: 'عشوائي', desc: 'الموقع يختار السائل والمسؤول' },
  { id: 'host', e: '🎙️', name: 'المقدّم يختار', desc: 'المقدّم يحدد مين يسأل مين' },
]

export default function Rules({ onClose }) {
  return (
    <div>
      <h3>📖 طريقة اللعب</h3>
      <ol className="rules" style={{ paddingInlineStart: 20, margin: 0 }}>
        <li><b>المقدّم يسوي جلسة</b> ويشارك الكود أو الباركود، والكل يدخل من جواله.</li>
        <li>كل لاعب <b>يقلب بطاقته</b>: الكل تطلع لهم نفس الكلمة… إلا <b>اللي برا السالفة</b> ما يعرفها (يعرف الفئة بس).</li>
        <li><b>جولة الأسئلة</b>: تسألون بعض أسئلة عن الكلمة بدون ما تفضحونها. اللي برا السالفة يحاول يجاري ويفهم الكلمة.</li>
        <li><b>التصويت</b>: كل واحد يصوّت على اللي يشك إنه برا السالفة.</li>
        <li>إذا انكشف، يحصل <b>فرصة أخيرة</b> يخمّن الكلمة من ٨ خيارات — إذا خمّنها صح يفوز!</li>
      </ol>
      <h3 className="mt16" style={{ fontSize: 18 }}>🏅 النقاط</h3>
      <ul className="rules" style={{ paddingInlineStart: 20, margin: 0 }}>
        <li>اللي برا السالفة يهرب (ما انكشف): <b>+٢</b></li>
        <li>انكشف وخمّن الكلمة صح: <b>+١</b> له</li>
        <li>انكشف وما خمّن: <b>+١</b> لكل واحد صوّت عليه صح</li>
      </ul>
      <h3 className="mt16" style={{ fontSize: 18 }}>🎙️ أنظمة الأسئلة</h3>
      <ul className="rules" style={{ paddingInlineStart: 20, margin: 0 }}>
        {MODES.map((m) => <li key={m.id}>{m.e} <b>{m.name}</b>: {m.desc}</li>)}
      </ul>
      <button className="btn primary block mt16" onClick={onClose}>فهمت 👍</button>
    </div>
  )
}
