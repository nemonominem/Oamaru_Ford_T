import json,sys
T=[]
def t(name,ref='',**e): T.append({"name":name,"ref":ref,"env":{"CASE":e.pop('CASE',name),**{k:str(v) for k,v in e.items()}}})
which=sys.argv[1]
if which=='train':
    t('memorial'); t('carts',CASE='figures',WHAT='carts'); t('people',CASE='figures',WHAT='people'); t('sheep',CASE='figures',WHAT='sheep')
    t('tyres'); t('calls')
    t('race-fair',CASE='race',STYLE='fair',MPH=24); t('crossing-watch',CASE='crossing',PART='watch')
    for v in('day','rain'): t('lap-'+v,CASE='lap',VAR=v)
    t('quiet-crossing',CASE='quiet',SPOT='crossing'); t('wild-2',CASE='wild',SEED=2); t('wild-5',CASE='wild',SEED=5); t('restart',WAIT=400)
    t('crossing-drive',CASE='crossing',PART='drive'); t('quiet-thames',CASE='quiet',SPOT='thames'); t('walls-0',CASE='walls',PART=0,PARTS=5); t('walls-3',CASE='walls',PART=3,PARTS=5)
    t('lap-night',CASE='lap',VAR='night'); t('lap-snow',CASE='lap',VAR='snow'); t('race-rough',CASE='race',STYLE='rough'); t('tiles-thames',CASE='tiles',ROUTE='thames'); t('tiles-ridge',CASE='tiles',ROUTE='ridge'); t('tidy',PART=0,PARTS=3); t('house')
    t('crossingrace',TRAIN='express-south')
if which=='jam':
    t('quiet-crossing',CASE='quiet',SPOT='crossing'); t('crossing-watch',CASE='crossing',PART='watch'); t('crossing-drive',CASE='crossing',PART='drive')
    t('lap-day',CASE='lap',VAR='day'); t('lap-rain',CASE='lap',VAR='rain'); t('race-fair',CASE='race',STYLE='fair',MPH=24); t('race-rough',CASE='race',STYLE='rough'); t('crossingrace',TRAIN='express-south'); t('quiet-thames',CASE='quiet',SPOT='thames')
if which=='last':
    t('calls'); t('people',CASE='figures',WHAT='people'); t('carts',CASE='figures',WHAT='carts'); t('sheep',CASE='figures',WHAT='sheep'); t('tiles-thames',CASE='tiles',ROUTE='thames'); t('tiles-harbour',CASE='tiles',ROUTE='harbour')
    t('race-fair',CASE='race',STYLE='fair',MPH=24); t('quiet-crossing',CASE='quiet',SPOT='crossing'); t('crossing-watch',CASE='crossing',PART='watch'); t('lap-night',CASE='lap',VAR='night'); t('lap-snow',CASE='lap',VAR='snow'); t('house')
if which=='fin':
    t('quiet-crossing',CASE='quiet',SPOT='crossing'); t('crossing-watch',CASE='crossing',PART='watch'); t('lap-day',CASE='lap',VAR='day'); t('lap-night',CASE='lap',VAR='night'); t('race-fair',CASE='race',STYLE='fair',MPH=24); t('race-rough',CASE='race',STYLE='rough')
    t('calls'); t('tiles-thames',CASE='tiles',ROUTE='thames'); t('tiles-harbour',CASE='tiles',ROUTE='harbour'); t('carts',CASE='figures',WHAT='carts')
if which=='jam2':
    t('quiet-crossing',CASE='quiet',SPOT='crossing'); t('crossing-watch',CASE='crossing',PART='watch'); t('lap-day',CASE='lap',VAR='day'); t('race-fair',CASE='race',STYLE='fair',MPH=24); t('race-rough',CASE='race',STYLE='rough'); t('quiet-harbour',CASE='quiet',SPOT='harbour'); t('wild-2',CASE='wild',SEED=2)
if which=='prog':
    t('programs',CASE='programs'); t('people',CASE='figures',WHAT='people')
if which=='end':
    t('lap-day',CASE='lap',VAR='day'); t('lap-rain',CASE='lap',VAR='rain'); t('race-fair',CASE='race',STYLE='fair',MPH=24); t('people',CASE='figures',WHAT='people'); t('programs',CASE='programs')
json.dump({"tests":T},open('/tmp/pt/plan.json','w'),indent=1)
