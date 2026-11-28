// ページ側(MAIN world)で動く小さな橋渡し。プレイヤーが今再生している videoId を読む。
//
// 拡張の側(isolated world)は videoId を DOM から推すしかない(プレイヤーバーの
// リンク → URL の v= → 埋め込みプレイヤーのリンク)。プレイヤーバーにリンクが
// 無い作りでは URL を使うが、曲送りの後も URL が前の曲のまま止まることがあった
// (実機)。YTM の歌詞は videoId で引くので、前の曲の歌詞が次の曲にも、その次の
// 曲にも出続けた。再生している動画を一番確かに知っているのはプレイヤー自身
// (getVideoData)で、それはページ側の JS からしか呼べない。
//  ・ytmi-video-id-stamp を受けたら、<html> の data-ytmi-video-id に書く
//    (DOM のイベントは両方の world のリスナーへその場で届くので、投げた側が
//    dispatchEvent から戻った時には書けている)
//  ・広告の間と、読めない時は空にする(拡張の側はこれまでどおり DOM から推す)
// 何も送らず、何も変えない。
(() => {
  const root = document.documentElement;
  const read = () => {
    const p = document.getElementById('movie_player');
    if (!p || typeof p.getVideoData !== 'function') return '';
    try {
      // 広告の videoId を曲として扱わない
      if (p.classList && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting'))) return '';
      const id = (p.getVideoData() || {}).video_id;
      return typeof id === 'string' ? id : '';
    } catch (e) {
      return '';
    }
  };
  document.addEventListener('ytmi-video-id-stamp', () => {
    const id = read();
    if (root.getAttribute('data-ytmi-video-id') !== id) root.setAttribute('data-ytmi-video-id', id);
  });
})();
