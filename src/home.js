import {createClient} from '@supabase/supabase-js';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Bookmark, ArrowDownLeft, SlidersHorizontal, Sparkles, RotateCcw, Layers, Sun, FileText, Store} from 'lucide-react';
import {stores} from './stores.ts';
import {canonicalPerfumeId} from './catalog.ts';
import {adaptRow,isCatalogRow,missing,filterHome,paginate,mostCommonNotes} from './home-data.ts';
let PERFUMES=[], QUICK_NOTES=[], selectedId='', heroSpotIndex=0, savedIds=[], savedOnlyMode=false, currentPage=1, db=null, session=null;
let catalogLoading=true, catalogFailed=false;
const pendingFavorites=new Set();
const iconMap={bookmark:Bookmark,'arrow-down-left':ArrowDownLeft,'sliders-horizontal':SlidersHorizontal,sparkles:Sparkles,'rotate-ccw':RotateCcw,layers:Layers,sun:Sun,'file-text':FileText,store:Store};
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function renderIcons(){for(const el of document.querySelectorAll('i[data-lucide]')){const I=iconMap[el.dataset.lucide];if(I)el.outerHTML=renderToStaticMarkup(createElement(I,{size:Number(el.getAttribute('width'))||16,'aria-hidden':true}));}}
function readArray(key,rows){try{const parsed=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(parsed))return [];const ids=new Set(rows.map(p=>p.id));return [...new Set(parsed.filter(id=>typeof id==='string').map(canonicalPerfumeId).filter(id=>ids.has(id)))];}catch(_){return [];}}
function readCompare(){return readArray('scentify-compare',PERFUMES).slice(0,4);}
function showMessage(message){const el=document.getElementById('dossier-message');if(el)el.textContent=message;}
function addToCompare(){if(!selectedId)return;const selected=readCompare();if(selected.includes(selectedId)){location.href='/app.html#/compare';return;}if(selected.length>=4){showMessage('حداکثر چهار عطر برای مقایسه. برای تغییر انتخاب‌ها به صفحه مقایسه بروید.');return;}try{localStorage.setItem('scentify-compare',JSON.stringify([...selected,selectedId]));document.getElementById('dossier-compare').textContent='مشاهده مقایسه';showMessage('به فهرست مقایسه اضافه شد. برای دیدن جدول روی «مشاهده مقایسه» بزنید.');}catch(_){showMessage('ذخیره در مرورگر در دسترس نیست. از صفحه مقایسه استفاده کنید.');}}
function renderPagination(pages){const el=document.getElementById('pagination');el.replaceChildren();if(pages<=1)return;const button=(text,delta,disabled)=>{const b=document.createElement('button');b.type='button';b.className='btn-pill btn-pill-cream btn-pill-sm';b.textContent=text;b.disabled=disabled;b.onclick=()=>{currentPage+=delta;applyFilters(false);document.getElementById('explorer').scrollIntoView({block:'start'});};return b;};const label=document.createElement('span');label.textContent='صفحه '+toPersianDigits(currentPage)+' از '+toPersianDigits(pages);el.append(button('قبلی',-1,currentPage===1),label,button('بعدی',1,currentPage===pages));}
function renderRetailers(){const el=document.getElementById('retailers-grid');el.replaceChildren();for(const store of stores){const article=document.createElement('article');article.className='retailer-card';const div=document.createElement('div');const head=document.createElement('div');head.className='retailer-head';const h=document.createElement('h3');h.className='retailer-name';h.textContent=store.name;const badge=document.createElement('span');badge.className='retailer-badge';badge.textContent=store.tags[0];head.append(h,badge);const p=document.createElement('p');p.className='retailer-desc';p.textContent=store.description;div.append(head,p);const a=document.createElement('a');a.className='retailer-domain';a.href=store.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='ورود به فروشگاه | '+new URL(store.url).hostname;a.setAttribute('aria-label','باز کردن سایت '+store.name);article.append(div,a);el.append(article);}}
    function toPersianDigits(num) {
      return Number(num).toLocaleString("fa-IR");
    }

    function getAllNotesForPerfume(p) {
      if (Array.isArray(p.allNotes) && p.allNotes.length > 0) {
        return p.allNotes;
      }
      const combined = [].concat(p.top || [], p.mid || [], p.base || []);
      return Array.from(new Set(combined));
    }

    function formatNoteLabel(noteStr) {
      const parts = String(noteStr).split(`|`);
      if (parts.length === 2) {
        return parts[1].trim() + ` (` + parts[0].trim() + `)`;
      }
      return noteStr;
    }

    function shortNoteFa(noteStr) {
      const parts = String(noteStr).split(`|`);
      if (parts.length === 2) {
        return parts[1].trim();
      }
      return noteStr;
    }

    function renderNotePills(containerEl, notes, clickEnabled) {
      if (!containerEl) return;
      containerEl.innerHTML = ``;
      if (!notes || notes.length === 0) {
        const span = document.createElement(`span`);
        span.className = `unregistered-text`;
        span.textContent = `ثبت نشده در سند`;
        containerEl.appendChild(span);
        return;
      }
      notes.forEach(function(n) {
        const btn = document.createElement(`button`);
        btn.type = `button`;
        btn.className = `tier-note-pill`;
        btn.textContent = formatNoteLabel(n);
        if (clickEnabled) {
          btn.title = `فیلتر عطرهای دارای نت ` + shortNoteFa(n);
          btn.onclick = function() {
            filterByNote(n);
          };
        } else {
          btn.onclick = function() {
            filterByNote(n);
          };
        }
        containerEl.appendChild(btn);
      });
    }

    function renderHeroSpotlight(perfume) {
      if (!perfume) return;
      const nameEl = document.getElementById(`hero-spot-name`);
      const brandEl = document.getElementById(`hero-spot-brand`);
      if (nameEl) {
        nameEl.innerHTML = `<bdi dir="ltr">` + escapeHtml(perfume.name) + `</bdi>`;
      }
      if (brandEl) {
        brandEl.innerHTML = escapeHtml(perfume.brandFa) + ` • <bdi dir="ltr">` + escapeHtml(perfume.conc) + `</bdi>`;
      }
      renderNotePills(document.getElementById(`hero-spot-top`), perfume.top, true);
      renderNotePills(document.getElementById(`hero-spot-mid`), perfume.mid, true);
      renderNotePills(document.getElementById(`hero-spot-base`), perfume.base, true);
    }

    function cycleHeroPerfume() {
      const candidates = PERFUMES.filter(function(p) {
        return p.top.length > 0 && p.mid.length > 0 && p.base.length > 0;
      });
      if (candidates.length === 0) return;
      heroSpotIndex = candidates.length>1 ? (heroSpotIndex + 1 + Math.floor(Math.random()*(candidates.length-1))) % candidates.length : 0;
      renderHeroSpotlight(candidates[heroSpotIndex]);
    }

    function focusSearchBox() {
      const searchEl = document.getElementById(`search-input`);
      if (searchEl) {
        searchEl.scrollIntoView({ behavior: `smooth`, block: `center` });
        searchEl.focus();
      }
    }

    function populateFilterDropdowns() {
      const fill=(id, values)=>{const el=document.getElementById(id);if(!el)return;while(el.options.length>1)el.remove(1);const entries=[...values].filter(([key])=>key!==''&&key!=null&&key!==missing);entries.sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'fa'));for(const [key,label] of entries){const opt=document.createElement('option');opt.value=String(key);opt.textContent=String(label);el.append(opt);}};
      const unique=(values)=>[...new Set(values)].map(v=>[v,v]);
      fill('brand-select',new Map(PERFUMES.map(p=>[p.brandEn,p.brandFa===p.brandEn?p.brandEn:p.brandFa+' ('+p.brandEn+')'])));
      fill('family-select',unique(PERFUMES.flatMap(p=>p.families)));
      fill('note-select',[...new Set(PERFUMES.flatMap(getAllNotesForPerfume))].map(n=>[n,formatNoteLabel(n)]));
      fill('conc-select',unique(PERFUMES.map(p=>p.conc)));
      fill('gender-select',unique(PERFUMES.map(p=>p.gender)));
      fill('year-select',unique(PERFUMES.map(p=>p.raw.year).filter(y=>y!=null)));
      fill('longevity-select',unique(PERFUMES.map(p=>p.longevity)));
      fill('sillage-select',unique(PERFUMES.map(p=>p.sillage)));
      for(const id of ['longevity-select','sillage-select']){const el=document.getElementById(id);if(el){el.disabled=el.options.length<=1;el.options[0].textContent=el.disabled?'داده‌ای ثبت نشده است':'همه';}}
    }

    function renderFamilyInsights() {
      const container = document.getElementById(`family-bars`);
      const familySelect = document.getElementById(`family-select`);
      if (!container) return;

      const counts = Object.create(null);
      PERFUMES.forEach(function(p) {
        (p.families || []).forEach(function(f) {
          counts[f] = (counts[f] || 0) + 1;
        });
      });

      const entries = Object.keys(counts)
        .map(function(k) { return { name: k, count: counts[k] }; })
        .sort(function(a, b) { return b.count - a.count; })
        .slice(0, 7);

      const maxVal = entries.length > 0 ? entries[0].count : 1;
      const activeFamily = familySelect ? familySelect.value : ``;

      container.innerHTML = ``;
      entries.forEach(function(item) {
        const btn = document.createElement(`button`);
        btn.type = `button`;
        btn.className = `family-bar-btn` + (activeFamily === item.name ? ` is-selected` : ``);
        btn.onclick = function() {
          if (!familySelect) return;
          familySelect.value = familySelect.value === item.name ? `` : item.name;
          applyFilters();
        };

        const lbl = document.createElement(`span`);
        lbl.className = `family-bar-label`;
        lbl.textContent = item.name;

        const track = document.createElement(`span`);
        track.className = `family-bar-track`;

        const fill = document.createElement(`span`);
        fill.className = `family-bar-fill`;
        fill.style.display = `block`;
        fill.style.width = Math.round((item.count / maxVal) * 100) + `%`;
        track.appendChild(fill);

        const cnt = document.createElement(`span`);
        cnt.className = `family-bar-count`;
        cnt.textContent = toPersianDigits(item.count);

        btn.appendChild(lbl);
        btn.appendChild(track);
        btn.appendChild(cnt);
        container.appendChild(btn);
      });
    }

    function renderQuickNotes() {
      const wrap = document.getElementById(`quick-notes-wrap`);
      const noteSelect = document.getElementById(`note-select`);
      if (!wrap) return;

      const activeNote = noteSelect ? noteSelect.value : ``;
      wrap.innerHTML = ``;

      QUICK_NOTES.forEach(function(noteStr) {
        const btn = document.createElement(`button`);
        btn.type = `button`;
        btn.className = `note-chip` + (activeNote === noteStr ? ` is-active` : ``);
        btn.textContent = shortNoteFa(noteStr);
        btn.onclick = function() {
          filterByNote(noteStr);
        };
        wrap.appendChild(btn);
      });
    }

    function filterByNote(noteStr) {
      const noteSelect = document.getElementById(`note-select`);
      if (!noteSelect) return;
      noteSelect.value = noteSelect.value === noteStr ? `` : noteStr;
      applyFilters();
      const explorerEl = document.getElementById(`explorer`);
      if (explorerEl) {
        explorerEl.scrollIntoView({ behavior: `smooth`, block: `start` });
      }
    }

    function toggleSavedOnly() {
      savedOnlyMode = !savedOnlyMode;
      const btn = document.getElementById(`saved-filter-btn`);
      if (btn) {
        btn.classList.toggle(`is-active`, savedOnlyMode);
      }
      applyFilters();
    }

    function updateSavedCounterUI() {
      const countEl = document.getElementById(`saved-count`);
      if (countEl) {
        countEl.textContent = toPersianDigits(savedIds.length);
      }
    }

    function persistAppState() {
      try { localStorage.setItem('scentify-home-selected',selectedId||'');if(!session)localStorage.setItem('scentify-guest-favorites',JSON.stringify(savedIds)); } catch (_) { /* browser storage may be disabled */ }
    }

    async function toggleBookmark(id,eventObj) {
      eventObj?.stopPropagation();
      if(!PERFUMES.some(p=>p.id===id)||pendingFavorites.has(id))return;
      const selected=savedIds.includes(id);
      if(session&&db){
        pendingFavorites.add(id);
        try {
          const user_id=session.user.id;
          const r=selected?await db.from('favorites').delete().match({user_id,perfume_id:id}):await db.from('favorites').upsert({user_id,perfume_id:id},{onConflict:'user_id,perfume_id',ignoreDuplicates:true});
          if(r.error)throw r.error;
        }catch(_){showMessage('ذخیره علاقه‌مندی ناموفق بود. دوباره تلاش کنید.');return;}finally{pendingFavorites.delete(id);}
      }
      savedIds=selected?savedIds.filter(x=>x!==id):[...new Set([...savedIds,id])];
      updateSavedCounterUI(); applyFilters(false); renderDossier(selectedId);persistAppState();
      showMessage(selected?'از منتخب‌ها حذف شد.':session?'در حساب شما ذخیره شد.':'در همین مرورگر ذخیره شد. برای همگام‌سازی در حساب وارد شوید.');
    }

    function toggleCurrentBookmark() {
      if (selectedId) {
        toggleBookmark(selectedId, null);
      }
    }

    function selectPerfume(id) {
      if(!PERFUMES.some(p=>p.id===id))return;
      selectedId = id;
      renderDossier(id);
      const cards = document.querySelectorAll(`.perfume-card`);
      cards.forEach(function(c) {
        c.classList.toggle(`is-selected`, c.dataset.id === id);
      });
      if (window.innerWidth <= 980) {
        const dossierEl = document.getElementById(`dossier-panel`);
        if (dossierEl) {
          dossierEl.scrollIntoView({ behavior: `smooth`, block: `start` });
        }
      }
      persistAppState();
    }

    function renderDossier(id) {
      const perfume = PERFUMES.find(function(p) { return p.id === id; }) || PERFUMES[0];
      if (!perfume) return;

      const brandEl = document.getElementById(`dossier-brand`);
      const titleEl = document.getElementById(`dossier-heading`);
      const subEl = document.getElementById(`dossier-conc-family`);
      const bookmarkBtn = document.getElementById(`dossier-bookmark-btn`);

      if (brandEl) brandEl.textContent = perfume.brandFa + ` (` + perfume.brandEn + `)`;
      if (titleEl) {
        titleEl.innerHTML = perfume.faName !== perfume.name
          ? escapeHtml(perfume.faName) + ` — <bdi dir="ltr">` + escapeHtml(perfume.name) + `</bdi>`
          : `<bdi dir="ltr">` + escapeHtml(perfume.name) + `</bdi>`;
      }
      if (subEl) {
        subEl.innerHTML = `<bdi dir="ltr">` + escapeHtml(perfume.conc) + `</bdi> • گروه بویایی: ` + escapeHtml(perfume.families.join(`، `)||missing);
      }
      if (bookmarkBtn) {
        const isSaved = savedIds.indexOf(perfume.id) !== -1;
        bookmarkBtn.classList.toggle(`is-saved`, isSaved);
        bookmarkBtn.setAttribute(`aria-pressed`, isSaved ? `true` : `false`);
      }

      renderNotePills(document.getElementById(`dossier-top-notes`), perfume.top, true);
      renderNotePills(document.getElementById(`dossier-mid-notes`), perfume.mid, true);
      renderNotePills(document.getElementById(`dossier-base-notes`), perfume.base, true);

      const accordsEl = document.getElementById(`dossier-accords`);
      if (accordsEl) {
        accordsEl.innerHTML = ``;
        const note=document.createElement("p");note.className="data-status";note.textContent=perfume.accords.length?"آکوردهای ثبت‌شده؛ شدت اندازه‌گیری نشده است.":missing;accordsEl.append(note);
        (perfume.accords || []).forEach(function(acc, idx) {
          const row = document.createElement(`div`);
          row.className = `accord-row`;

          const lbl = document.createElement(`span`);
          lbl.className = `accord-name`;
          lbl.textContent = acc;

          const track = document.createElement(`span`);
          track.className = `accord-track`;

          const fill = document.createElement(`span`);
          fill.className = `accord-fill`;
          fill.style.display = `block`;
          fill.style.width = `100%`;
          track.appendChild(fill);

          row.appendChild(lbl);
          row.appendChild(track);
          accordsEl.appendChild(row);
        });
      }

      const seasonsEl = document.getElementById(`dossier-seasons`);
      if (seasonsEl) {
        seasonsEl.innerHTML = ``;
        const allSeasons = [`بهار`, `تابستان`, `پاییز`, `زمستان`];
        if(!perfume.seasons.length){seasonsEl.textContent=missing;} else
        allSeasons.forEach(function(s) {
          const pill = document.createElement(`div`);
          const suitable = (perfume.seasons || []).indexOf(s) !== -1;
          pill.className = `season-pill` + (suitable ? ` is-suitable` : ``);
          pill.textContent = s + (suitable ? ` ✓` : ``);
          seasonsEl.appendChild(pill);
        });
      }

      const specsEl = document.getElementById(`dossier-specs`);
      if (specsEl) {
        const specs = [
          { k: `خانواده بویایی`, v: perfume.families.join(`؛ `)||missing },
          { k: `غلظت`, v: perfume.conc },
          { k: `سال معرفی`, v: perfume.year },
          { k: `جنسیت`, v: perfume.gender },
          { k: `نام عطار`, v: perfume.perfumer },
          { k: `موقعیت استفاده`, v: perfume.occasion }, {k:`ماندگاری`,v:perfume.longevity}, {k:`پخش بو`,v:perfume.sillage}
        ];
        specsEl.innerHTML = ``;
        specs.forEach(function(item) {
          const box = document.createElement(`div`);
          box.className = `spec-item`;
          const kEl = document.createElement(`span`);
          kEl.className = `spec-key`;
          kEl.textContent = item.k;
          const vEl = document.createElement(`span`);
          vEl.className = `spec-val`;
          vEl.textContent = item.v;
          box.appendChild(kEl);
          box.appendChild(vEl);
          specsEl.appendChild(box);
        });
      }

      const allNotesEl = document.getElementById(`dossier-all-notes`);
      if (allNotesEl) {
        const list = getAllNotesForPerfume(perfume).map(formatNoteLabel).join(` • `);
        allNotesEl.textContent = `همه نت‌های بویایی: ` + (list||missing);
      }

      const idEl = document.getElementById(`dossier-id`);
      if (idEl) {
        idEl.innerHTML = `شناسه رکورد: <bdi dir="ltr">` + escapeHtml(perfume.id) + `</bdi>`;
      }
      document.getElementById('dossier-description').textContent=perfume.description||'';
      const source=document.getElementById('dossier-source');source.hidden=!perfume.source;if(perfume.source)source.href=perfume.source;else source.removeAttribute('href');
      document.getElementById('dossier-detail').href='/app.html#/perfume/'+encodeURIComponent(perfume.id);
      document.getElementById('dossier-store').href='/app.html#/stores/'+encodeURIComponent(perfume.id);
      document.getElementById('dossier-compare').textContent=readCompare().includes(perfume.id)?'مشاهده مقایسه':'افزودن به مقایسه';

    }

    function applyFilters(resetPage=true) {
      if(catalogLoading)return;
      if(catalogFailed){document.getElementById('dossier-panel').hidden=true;document.getElementById('result-counter').textContent='بانک اطلاعاتی در دسترس نیست';document.getElementById('perfume-grid').innerHTML='<div class="empty-state" role="alert"><strong>بارگیری بانک اطلاعاتی ناموفق بود.</strong><p>اتصال اینترنت را بررسی کنید و صفحه را دوباره بارگیری کنید.</p><a class="btn-pill btn-pill-black" href="/">بارگیری دوباره</a></div>';return;}
      const get=id=>document.getElementById(id)?.value||'';
      const filters={q:get('search-input'),brand:get('brand-select'),family:get('family-select'),note:get('note-select'),season:get('season-select'),concentration:get('conc-select'),gender:get('gender-select'),year:get('year-select'),longevity:get('longevity-select'),sillage:get('sillage-select')};
      if(resetPage)currentPage=1;
      const filtered=filterHome(PERFUMES,filters,savedOnlyMode,savedIds);
      const result=paginate(filtered,currentPage,12);currentPage=result.page;
      if(filtered.length && !filtered.some(p=>p.id===selectedId)){selectedId=result.items[0]?.id||filtered[0].id;renderDossier(selectedId);}
      renderPerfumeGrid(result.items);renderPagination(result.pages);renderFamilyInsights();renderQuickNotes();
      document.getElementById('dossier-panel').hidden=!filtered.length;
      const counter=document.getElementById('result-counter');if(counter)counter.textContent='نمایش '+toPersianDigits(filtered.length)+' عطر از '+toPersianDigits(PERFUMES.length)+' رکورد';
    }

    function renderPerfumeGrid(items) {
      const grid = document.getElementById(`perfume-grid`);
      if (!grid) return;
      grid.innerHTML = ``;

      if (items.length === 0) {
        const empty = document.createElement(`div`);
        empty.className = `empty-state`;
        empty.innerHTML = `
          <svg class="retro-star" width="32" height="32" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 0L14.5 9.5L24 12L14.5 14.5L12 24L9.5 14.5L0 12L9.5 9.5Z"/>
          </svg>
          <strong>هیچ عطری با ترکیب فیلترهای فعلی یافت نشد</strong>
          <p>فیلترهای برند، نت یا گروه بویایی را تغییر دهید یا همه فیلترها را بازنشانی کنید.</p>
          <button type="button" class="btn-pill btn-pill-black" onclick="resetAllFilters()">نمایش همه عطرها</button>
        `;
        grid.appendChild(empty);
        return;
      }

      items.forEach(function(p) {
        const wrap = document.createElement(`div`);
        wrap.className = `card-wrapper`;

        const card = document.createElement(`article`);
        card.className = `perfume-card` + (p.id === selectedId ? ` is-selected` : ``);
        card.dataset.id = p.id;
        card.tabIndex = 0;
        card.onclick = function() {
          selectPerfume(p.id);
        };
        card.onkeydown = function(e) {
          if (e.target===card && (e.key === `Enter` || e.key === ` `)) {
            e.preventDefault();
            selectPerfume(p.id);
          }
        };

        const topRow = document.createElement(`div`);
        topRow.className = `card-top-row`;

        const brandSpan = document.createElement(`span`);
        brandSpan.className = `card-brand-pill`;
        brandSpan.textContent = p.brandFa;

        const bmBtn = document.createElement(`button`);
        bmBtn.type = `button`;
        const isSaved = savedIds.indexOf(p.id) !== -1;
        bmBtn.className = `bookmark-btn` + (isSaved ? ` is-saved` : ``);
        bmBtn.setAttribute(`aria-label`, `نشان کردن ` + p.name);
        bmBtn.setAttribute(`aria-pressed`, isSaved ? `true` : `false`);
        bmBtn.innerHTML = `<i data-lucide="bookmark" width="16" height="16"></i>`;
        bmBtn.onclick = function(e) {
          toggleBookmark(p.id, e);
        };

        topRow.appendChild(brandSpan);
        topRow.appendChild(bmBtn);

        const titleEl = document.createElement(`h3`);
        titleEl.className = `card-title`;
        titleEl.innerHTML = p.faName !== p.name
          ? escapeHtml(p.faName) + ` (<bdi dir="ltr">` + escapeHtml(p.name) + `</bdi>)`
          : `<bdi dir="ltr">` + escapeHtml(p.name) + `</bdi>`;

        const metaRow = document.createElement(`div`);
        metaRow.className = `card-meta-row`;

        p.families.forEach(function(fam) {
          const tag = document.createElement(`span`);
          tag.className = `meta-tag meta-tag-olive`;
          tag.textContent = fam;
          metaRow.appendChild(tag);
        });

        if (p.conc && p.conc !== `ثبت نشده`) {
          const concTag = document.createElement(`span`);
          concTag.className = `meta-tag`;
          concTag.innerHTML = `<bdi dir="ltr">` + escapeHtml(p.conc) + `</bdi>`;
          metaRow.appendChild(concTag);
        }

        const accordsEl = document.createElement(`p`);
        accordsEl.className = `card-accords-line`;
        accordsEl.textContent = `آکوردها: ` + ((p.accords || []).slice(0, 4).join(` • `)||missing);

        const actionRow = document.createElement(`div`);
        actionRow.className = `card-action-row`;

        const seasonText = document.createElement(`span`);
        seasonText.className = `card-season-text`;
        seasonText.textContent = `فصل: ` + ((p.seasons || []).join(`، `)||missing);

        const viewBtn = document.createElement(`button`);
        viewBtn.type = `button`;
        viewBtn.className = `btn-pill btn-pill-black btn-pill-sm`;
        viewBtn.textContent = `شناسنامه کامل`;
        viewBtn.onclick = function(e) {
          e.stopPropagation();
          selectPerfume(p.id);
        };

        actionRow.appendChild(seasonText);
        actionRow.appendChild(viewBtn);

        const bodyGroup = document.createElement(`div`);
        bodyGroup.style.display = `grid`;
        bodyGroup.style.gap = `var(--space-sm)`;
        bodyGroup.appendChild(topRow);
        bodyGroup.appendChild(titleEl);
        bodyGroup.appendChild(metaRow);
        bodyGroup.appendChild(accordsEl);

        card.appendChild(bodyGroup);
        card.appendChild(actionRow);
        wrap.appendChild(card);
        grid.appendChild(wrap);
      });

      renderIcons();
    }

    function resetAllFilters() {
      for(const id of ['search-input','brand-select','family-select','note-select','season-select','conc-select','gender-select','year-select','longevity-select','sillage-select']){const el=document.getElementById(id);if(el)el.value='';}
      savedOnlyMode=false;document.getElementById('saved-filter-btn')?.classList.remove('is-active');applyFilters();
    }

    async function initApp() {
      renderRetailers();renderIcons();
      let rows=[];let status='کاتالوگ محلی دارای منبع';
      document.getElementById('dossier-panel').hidden=true;
      try {
        const r=await fetch('/api/config',{cache:'no-store',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('config');const c=await r.json();
        if(c.url&&c.anonKey){
          db=createClient(c.url,c.anonKey);
          const online=[];for(let i=0;;i+=500){const {data,error}=await db.from('perfumes').select('*').order('id').range(i,i+499);if(error)throw error;if(!Array.isArray(data)||!data.every(isCatalogRow))throw Error('Invalid catalog');online.push(...data);if(data.length<500)break;}
          rows=online;status='متصل به بانک اطلاعاتی';
        }
      } catch(_) {status='اتصال زنده ناموفق؛ نمایش نسخه محلی';}
      if(!rows.length&&status!=='متصل به بانک اطلاعاتی'){
        try{const r=await fetch('/catalog-data.json');if(!r.ok)throw Error('catalog');rows=await r.json();if(!Array.isArray(rows)||!rows.every(isCatalogRow))throw Error('Invalid catalog');}catch(_){rows=[];status='بانک اطلاعاتی در دسترس نیست؛ صفحه را دوباره بارگیری کنید.';}
      }
      catalogFailed=status.startsWith('بانک اطلاعاتی در دسترس نیست');
      PERFUMES=rows.map(adaptRow);QUICK_NOTES=mostCommonNotes(PERFUMES);
      document.getElementById('catalog-status').textContent=status;
      document.getElementById('total-records').textContent=toPersianDigits(PERFUMES.length);
      document.getElementById('total-brands').textContent=toPersianDigits(new Set(PERFUMES.map(p=>p.brandEn)).size);
      document.getElementById('indexed-sample-count').textContent=toPersianDigits(PERFUMES.filter(p=>p.top.length&&p.mid.length&&p.base.length).length);
      const candidates=PERFUMES.filter(p=>p.top.length&&p.mid.length&&p.base.length);const first=candidates[0]||PERFUMES[0];selectedId=first?.id||'';
      try{const old=canonicalPerfumeId(localStorage.getItem('scentify-home-selected')||'');if(PERFUMES.some(p=>p.id===old))selectedId=old;}catch(_){}
      if(db){try{const {data}=await db.auth.getSession();session=data.session;}catch(_){} }
      if(session&&db){
        document.getElementById('account-link').textContent='پروفایل';document.getElementById('account-link').href='/app.html#/profile';
        try{const {data,error}=await db.from('favorites').select('perfume_id').eq('user_id',session.user.id);if(error)throw error;const valid=new Set(PERFUMES.map(p=>p.id));savedIds=[...new Set((data||[]).map(x=>x.perfume_id).filter(id=>valid.has(id)))];}catch(_){showMessage('علاقه‌مندی حساب موقتاً قابل بارگیری نیست.');}
        try{const {data,error}=await db.from('admin_users').select('user_id').eq('user_id',session.user.id).maybeSingle();if(!error&&data)document.getElementById('admin-link').hidden=false;}catch(_){}
      }else savedIds=readArray('scentify-guest-favorites',PERFUMES);
      catalogLoading=false;populateFilterDropdowns();renderHeroSpotlight(first);updateSavedCounterUI();applyFilters();renderDossier(selectedId);renderIcons();
      if(!PERFUMES.length){document.getElementById('hero-spot-name').textContent='اطلاعات در دسترس نیست';document.getElementById('dossier-heading').textContent='اطلاعات در دسترس نیست';}
    }

Object.assign(window,{toggleSavedOnly,focusSearchBox,cycleHeroPerfume,applyFilters,resetAllFilters,toggleCurrentBookmark,addToCompare});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initApp,{once:true});else initApp();
