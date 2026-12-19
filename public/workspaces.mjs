import { esc } from './shared/html.mjs';

// Bind to this document for its entire lifetime. Switching companies navigates
// to a fresh page. Requests still pending in another tab retain its scope.
export function workspaceClient(id, fetcher = fetch) {
  const scope = encodeURIComponent(id);
  return {
    id,
    fetch(path, options = {}) {
      if (!path.startsWith('/api/')) throw new TypeError('工作区只能请求本站接口。');
      const headers = new Headers(options.headers);
      headers.set('X-CreatorDesk-Workspace',id);
      return fetcher(path,{...options,headers,mode:'same-origin',credentials:'same-origin',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
    },
    link(path) { return path + (path.includes('?') ? '&' : '?') + 'workspace=' + scope; },
  };
}

export function selectWorkspace(items, requested) {
  const selected = requested === null ? items[0] : items.find(item => item.id === requested);
  if (!selected) throw new Error('你已无法访问这个工作区，请重新选择。');
  return selected;
}

export async function loadWorkspace({picker,openModal,me,toast,isBusy}) {
  const response = await fetch('/api/workspaces',{cache:'no-store',credentials:'same-origin',redirect:'error',referrerPolicy:'no-referrer'});
  const list = await response.json().catch(()=>null);
  if (!response.ok || !list?.items?.length) throw new Error(list?.message || '工作区列表无法加载，请刷新重试。');
  const url = new URL(location.href);
  const current = selectWorkspace(list.items,url.searchParams.get('workspace'));
  const client = workspaceClient(current.id);
  const canCreate = current.id === 'main' && list.canCreate;
  const workspaceUrl = (id, view) => '/workspace.html?workspace=' + encodeURIComponent(id) + '#' + view;
  url.searchParams.set('workspace',current.id);
  history.replaceState(null,'',url.pathname + url.search + url.hash);
  document.title = current.name + ' · CreatorDesk';
  picker.hidden = false;
  picker.innerHTML = list.items.length === 1
    ? '<strong title="' + esc(current.name) + '">' + esc(current.name) + '</strong>'
    : '<select aria-label="切换工作区">' + list.items.map(item =>
      '<option value="' + esc(item.id) + '"' + (item.id===current.id?' selected':'') + '>' + esc(item.name) + '</option>'
    ).join('') + '</select>';
  const select = picker.querySelector('select');
  select?.addEventListener('change',()=>{
    if (isBusy()) { select.value=current.id; toast('正在保存，请稍后切换。'); return; }
    location.assign(workspaceUrl(select.value,'overview'));
  });

  function settings() {
    return `<section class="panel workspace-card" aria-label="当前工作区">
      <div><p class="hint">当前工作区</p><h2>${esc(current.name)}</h2>
      <p class="hint">成员只在本工作区共享项目、达人和合作记录。个人 API 需要分别连接。</p></div>
      <div class="actions">
        ${me()?.role==='admin' ? '<button type="button" data-space="rename">修改名称</button>' : ''}
        ${canCreate ? '<button type="button" class="primary" data-space="create">新建工作区</button>' : ''}
      </div>
    </section>`;
  }

  function edit(action) {
    const creating = action === 'create';
    const note = creating ? '新工作区从空白开始。指定其他公司的管理员时，你不会自动加入，系统也不会代发邮件。' : '所有本工作区成员都将看到新名称。';
    openModal(creating?'新建工作区':'修改工作区名称',note,`<form method="dialog" id="workspaceEditor">
      <label>工作区名称<input name="name" value="${creating?'':esc(current.name)}" placeholder="例如，远山美妆" required maxlength="60"></label>
      ${creating?`<label>首位管理员登录邮箱<input type="email" name="adminEmail" value="${esc(me().email)}" maxlength="254" required></label>
        <p class="hint">填写自己的邮箱即可在顶部切换工作区。为其他公司开通时，请核对对方登录邮箱。</p>`:''}
      <p class="form-error" role="alert"></p>
      <div class="formactions"><button type="button" data-close>取消</button><button class="primary" type="submit">${creating?'创建工作区':'保存名称'}</button></div>
    </form>`);
    const form = document.getElementById('workspaceEditor');
    form.onsubmit = async event => {
      event.preventDefault();
      const submit = form.querySelector('[type=submit]');
      if (submit.disabled) return;
      submit.disabled = true;
      const input = Object.fromEntries(new FormData(form));
      try {
        const res = await client.fetch('/api/workspaces',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,...input})});
        const result = await res.json();
        if (!res.ok) throw new Error(result.message || '保存失败。');
        if (creating && !result.joined) {
          openModal('工作区已创建',result.name,`<p class="workspace-notice">请通知 ${esc(input.adminEmail)} 使用该邮箱登录本站。对方可在“团队与设置”中添加同事。</p>
            <div class="formactions"><button type="button" data-close>完成</button></div>`);
        } else if (creating) location.assign(workspaceUrl(result.id,'settings'));
        else location.reload();
      } catch(error) {
        form.querySelector('[role=alert]').textContent = error.message;
        submit.disabled = false;
      }
    };
  }
  document.addEventListener('click',event=>{
    const button = event.target.closest('[data-space]');
    if (button && me()?.role === 'admin' && !isBusy()) edit(button.dataset.space);
  });
  return {...client,settings};
}
