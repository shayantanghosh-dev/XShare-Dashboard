"""Opt-in production smoke tests. Synthetic data only, no load or owner credentials."""
import os, json, re, secrets
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

RESULTS=[]
FAILURES=[]
BASE=os.environ["QA_LIVE_BASE"].rstrip("/")
WIDTHS=(1440,768,390,320)
def record(name, status, **details):
    result={"check":name,"status":status,**details}
    RESULTS.append(result)
    print(json.dumps(result,ensure_ascii=True),flush=True)
    if status=="FAIL": FAILURES.append(name)
def step(name, fn):
    try:
        fn()
        record(name,"PASS")
        return True
    except Exception as e:
        # Do not emit actual form contents, account passwords, cookies or raw responses.
        record(name,"FAIL",error=str(e).split("Call log:")[0][:320])
        return False
def wait_ready(page):
    # Allow layout/fonts and lazy view transition to settle; not a load benchmark.
    page.wait_for_timeout(350)
def layout(page,name):
    for width in WIDTHS:
        page.set_viewport_size({"width":width,"height":900})
        wait_ready(page)
        r=page.evaluate("""() => {
          const root=document.documentElement;
          const overflow=[];
          if(root.scrollWidth>root.clientWidth+2){
            for(const el of document.querySelectorAll('body *')){
              const r=el.getBoundingClientRect(),s=getComputedStyle(el);
              if(r.width && r.height && r.right>root.clientWidth+2 && s.display!=='none' && s.position!=='fixed'){
                 if(overflow.length<6) overflow.push(el.tagName+'.'+String(el.className?.baseVal||el.className||'').slice(0,90));
              }
            }
          }
          return {viewport: root.clientWidth,scrollWidth:root.scrollWidth,overflow};
        }""")
        record(f"{name} / {width}px","PASS" if r["scrollWidth"]<=r["viewport"]+2 else "FAIL",**r)
    page.set_viewport_size({"width":1440,"height":900})
def go(page,path):
    response=page.goto(BASE+path,wait_until="domcontentloaded",timeout=120000)
    assert response and response.status<400, f"Navigation HTTP {response.status if response else 'no response'}"
def button(page,name):
    return page.get_by_role("button",name=name,exact=True)
def heading(page,name):
    expect(page.get_by_role("heading",name=name,exact=True).first).to_be_visible(timeout=120000)
def unique():
    return "qa_"+secrets.token_hex(5), "Qa-"+secrets.token_urlsafe(18)+"!"
def main(run):
    with sync_playwright() as p:
        browser=p.chromium.launch()
        context=browser.new_context(viewport={"width":1440,"height":900},accept_downloads=True)
        page=context.new_page()
        page.set_default_timeout(25000)
        crash=[]
        page.on("pageerror",lambda error:crash.append(str(error)[:180]))
        try: run(page)
        except Exception as e: record("journey","FAIL",error=str(e).split("Call log:")[0][:320])
        if crash: record("Uncaught browser exceptions","FAIL",count=len(crash),messages=crash[:5])
        else: record("Uncaught browser exceptions","PASS")
        context.close()
        browser.close()
    Path("live-e2e-report.json").write_text(json.dumps({"results":RESULTS,"failures":FAILURES},indent=2))
    print(json.dumps({"checks":len(RESULTS),"failures":FAILURES}),flush=True)
    if FAILURES: raise SystemExit(1)

def run(page):
    go(page,"/")
    heading(page,"Welcome back")
    layout(page,"Sign in")
    button(page,"Create account").click()
    heading(page,"Create your account")
    layout(page,"Registration")
    expect(page.get_by_label("Password",exact=True)).to_have_attribute("minlength","12")
    button(page,"Show password").click()
    expect(page.get_by_label("Password",exact=True)).to_have_attribute("type","text")
    button(page,"Hide password").click()
    record("Registration fields and password toggle","PASS")
    page.get_by_role("button",name=re.compile("Back to sign in")).click()
    button(page,"Forgot password?").click()
    heading(page,"Reset your password")
    layout(page,"Password recovery")
    page.get_by_role("button",name=re.compile("Back to sign in")).click()
    # An intentional invalid login only; do not send email or request a reset.
    page.get_by_label("Email",exact=True).fill("qa-"+secrets.token_hex(6)+"@example.invalid")
    page.get_by_label("Password",exact=True).fill("Invalid-QA-"+secrets.token_hex(10))
    page.locator(".auth-btn-primary").click()
    expect(page.locator(".auth-error")).to_be_visible(timeout=120000)
    record("Invalid credentials rejected","PASS")
    button(page,"Explore sample workspace").click()
    heading(page,"Overview")
    record("Sample workspace","PASS")
    nav=page.get_by_role("navigation",name="Workspace navigation")
    def view(label,title=None):
        nav.get_by_role("button",name=re.compile("^"+re.escape(label)+r"(?:\s*\d+)?$")).click()
        heading(page,title or label)
        wait_ready(page)
        layout(page,title or label)
    layout(page,"Overview")
    view("Analytics")
    for tab in ("Internships","Jobs","Scholarships","Hackathons"):
        page.locator(".analytics-tab").filter(has_text=tab).click()
        wait_ready(page)
    record("Analytics tabs","PASS")
    for label in ("Jobs","Internships","Hackathons","Scholarships"):
        def category():
            view(label,"All "+label)
            save=page.get_by_role("button",name="Save opportunity").first
            expect(save).to_be_visible()
            save.click()
            expect(page.get_by_role("button",name="Remove bookmark").first).to_be_visible()
            with page.expect_download(timeout=25000) as info:
                button(page,"Export CSV").click()
            assert info.value.suggested_filename.endswith(".csv")
        step("Browse, bookmark and export "+label,category)
    view("Saved")
    expect(page.get_by_role("button",name="Remove bookmark").first).to_be_visible()
    record("Saved listing retained","PASS")
    view("Pipeline","Ingestion Pipeline")
    page.get_by_role("button",name="Open profile").click()
    heading(page,"Profile")
    layout(page,"Profile")
    view("Resume","Resume Builder")
    expect(page.get_by_placeholder("Resume title")).to_be_visible(timeout=120000)
    def resume():
        page.get_by_placeholder("Resume title").fill("Synthetic QA Resume")
        button(page,"Save").click()
        expect(page.get_by_text("Saved",exact=False).first).to_be_visible()
        with page.expect_download(timeout=120000) as info:
            page.get_by_role("button",name=re.compile("Export PDF")).click()
        assert info.value.suggested_filename.endswith(".pdf")
    step("Edit and export sample resume",resume)
    view("ATS Checker")
    button(page,"Check ATS score").click()
    expect(page.get_by_text("ATS readiness:",exact=False)).to_be_visible(timeout=120000)
    layout(page,"ATS score result")
    button(page,"Exit sample workspace").click()
    heading(page,"Welcome back")
    record("Exit isolated sample","PASS")
    record("Verified-email signup and real account login","SKIP",reason="Requires a controlled mailbox; no email was sent")

if __name__=="__main__": main(run)
