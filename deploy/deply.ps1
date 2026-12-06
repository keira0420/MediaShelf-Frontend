Set-Location C:\Media-Center\Media-Center-Frontend\
git pull
npm i -f
npm run build
Remove-Item C:\Tomcat\webapps\media-center\ -Recurse
Copy-Item .\media-center -Recurse C:\Tomcat\webapps\media-center
