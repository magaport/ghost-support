/**
 * HTMLエスケープを行う
 * @param {string} str - エスケープする文字列
 * @returns {string} エスケープされた文字列
 */
function escapeHtml(str) {
  if (typeof str !== 'string') {
    return "";
  }

  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Ghost に置いた画像の URL を、幅を縮めた WebP の URL に変える
 * 外部の画像は Ghost で変換できないため、そのまま返す
 * @param {string} url - 画像のURL
 * @param {number} width - package.json の image_sizes にある幅
 * @returns {string} 変換後の画像のURL
 */
function resizedImageUrl(url, width) {
    const {origin, pathname} = new URL(url, window.location.href);
    const prefix = '/content/images/';
    if (origin !== window.location.origin || !pathname.startsWith(prefix)) {
        return url;
    }

    return `${prefix}size/w${width}/format/webp/${pathname.slice(prefix.length)}`;
}

/**
 * 投稿データからcard.hbsパーシャルと同様のHTMLカードを生成
 * @param {Object} post - 投稿オブジェクト
 * @param {string} post.url - 投稿のURL
 * @param {string} post.title - 投稿のタイトル
 * @param {string} [post.feature_image] - アイキャッチ画像のURL
 * @param {string} [post.excerpt] - 投稿の抜粋
 * @param {string} post.published_at - 公開日時
 * @param {Array} [post.tags] - タグの配列
 * @param {Object} [post.group] - グループオブジェクト
 * @param {Object} [options] - オプション設定
 * @param {boolean} [options.isShowLikeButton] - いいねボタンを表示するかどうか
 * @param {boolean} [options.isLiked] - いいね状態かどうか
 * @returns {string} HTMLカードの文字列
 */
function createPostCard(post, options = {}) {
    const featureImage = post.feature_image;
    const groupLogoImage = post.group?.logo_image;
    const tags = post.tags ? post.tags : [];
    const {isShowLikeButton = false, isLiked = false} = options;

    // 日付をフォーマット
    const publishedDate = new Date(post.published_at);
    const formattedDate = publishedDate
        .toLocaleDateString('ja-JP', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        })
        .replace(/\//g, '.');

    // datetime属性用のフォーマット (YYYY-MM-DD)
    const datetimeFormat = publishedDate.toISOString().split('T')[0];

    // タグのHTMLをタグページリンク付きで生成
    const tagHtml = tags.map((tag) => {
        const tagUrl = tag.url || (tag.slug ? `/tag/${tag.slug}/` : '#');
        return `<a href="${tagUrl}" class="card-tags__link">#${escapeHtml(tag.name)}</a>`;
    }).join('');

    // 画像URLの生成（サイズ付き）
    const featureImageUrl = featureImage ? resizedImageUrl(featureImage, 600) : '/assets/images/default-post-image.png?';
    const backgroundStyle = `background-image: url(${featureImageUrl})`;

    // いいねボタンのHTML生成
    const likeButtonHtml = isShowLikeButton ? `
        <div class="card-like-button gh-post-like-wrapper">
            <button
                class="gh-post-like-button favorite"
                data-post-id="${post.id}"
                data-member-id=""
                data-liked="${isLiked}"
                type="button"
                aria-label="${isLiked ? 'お気に入り解除' : 'お気に入り'}"
            >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                          class="favorite-heart"
                          stroke-width="2"/>
                </svg>
            </button>
        </div>
    ` : '';

    return `
        <article class="card">
            <div class="card-image">
                <a class="post-feature-image" href="${post.url}" style="${backgroundStyle}"></a>
                ${
                    groupLogoImage
                        ? `<a class="post-magazine-logo" href="/magazine?group=${post.group.slug}" class="card-magazine-logo" style="background-image: url(${resizedImageUrl(groupLogoImage, 160)})"></a>`
                        : ''
                }
                ${likeButtonHtml}
            </div>

            <div class="card-content"}>
                <h2 class="card-title">
                    ${escapeHtml(post.title)}
                </h2>
                ${
                    post.excerpt
                        ? `<p class="card-excerpt">${escapeHtml(post.excerpt)}</p>`
                        : ''
                }
                ${
                    tags.length > 0
                        ? `
                <div class="card-tags">
                    ${tagHtml}
                </div>
                `
                        : ''
                }

                <time class="card-date" datetime="${datetimeFormat}">
                    ${formattedDate}
                </time>
                <span class="card-readmore">
                    続きを読む
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M9 6l6 6-6 6" stroke="#0c060c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                </span>
                <a href="${post.url}" class="card-content__overlay" aria-label="${escapeHtml(post.title)}"></a>
            </div>
        </article>
    `;
}

/**
 * 投稿カードを表示
 * @param {Array} posts - 投稿一覧
 * @param {string} selector - セクションのセレクタ
 * @param {Object} [options] - オプション設定
 * @param {boolean} [options.isShowLikeButton] - いいねボタンを表示するかどうか
 * @param {boolean} [options.isLiked] - いいね状態かどうか
 */
function displayArticleCards(posts, selector, options = {}) {
  const container = document.querySelector(selector);
  if (!container) {
      return;
  }

  posts.forEach(post => {
      const cardHtml = createPostCard(post, options);
      container.insertAdjacentHTML('beforeend', cardHtml);
  });

  window.Source?.cardTags?.update();
}

function clearElements(selector) {
    const container = document.querySelector(selector);
    if (container) {
        container.innerHTML = '';
    }
}

function displaySearchResultsSummary(selector, length) {
    const container = document.querySelector(selector);
    if (!container) {
        return;
    }

    container.innerHTML = `
        <div class='search_results__header-tag'>Search Result</div>
        <h1 class='search_results__header-title'>
            検索結果: ${length}件
        </h1>
    `
}

function displayNoResultsMessage(selector) {
    const container = document.querySelector(selector);
    if (!container) {
        return;
    }

    container.innerHTML = `
        <div class='search_results__header'>
            <div class='search_results__header-tag'>sorry</div>
            <div class='search_results__header-title'>
                検索結果が見つかりませんでした。<br/>条件を変更して再度検索してください。
            </div>
        </div>
   `;
}
