const title = '天立老醋CRM平台 · 经销商订货';

function onShareAppMessage() {
  return {
    title,
    path: '/pages/login/login',
    imageUrl: '/images/share-card.png',
  };
}

function onShareTimeline() {
  return {
    title,
    query: '',
    imageUrl: '/images/share-card.png',
  };
}

module.exports = { onShareAppMessage, onShareTimeline };
