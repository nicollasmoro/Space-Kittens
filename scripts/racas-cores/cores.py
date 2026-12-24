# lista de cores por rosto (original + naturais sem repetir a original)
ALL=['preto','cinza','laranja','creme','chocolate','branco','lilas']
SKIP={'phoebe':['preto','branco'],'tita':['preto','branco'],'sphynx':['creme'],'maine-coon':['chocolate'],'oriental':['chocolate'],
 'exotico':['cinza'],'filhote':['creme'],'curl':['cinza'],'rex':['lilas'],'manul':['creme'],'lobinho':['cinza'],'caracal':['laranja']}
def cores(f): return [c for c in ALL if c not in SKIP[f]]
NOME={'preto':'Preto','cinza':'Cinza','laranja':'Laranja','creme':'Creme','chocolate':'Chocolate','branco':'Branco','lilas':'Lilás'}
FNOME={'phoebe':'Cometa','tita':'Nebulosa','sphynx':'Sphynx','maine-coon':'Maine Coon','oriental':'Oriental','exotico':'Exótico','filhote':'Filhotinho','curl':'Orelha Enrolada','rex':'Rex','manul':'Manul','lobinho':'Lobisomem','caracal':'Caracal'}
