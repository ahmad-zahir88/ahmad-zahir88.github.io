import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { CurriculumVitaeComponent } from './components/curriculum-vitae/curriculum-vitae.component';
import { PersonalInfoComponent } from './components/personal-info/personal-info.component';
import { ContactMeComponent } from './components/contact-me/contact-me.component';
import { FlightComponent } from './components/flight/flight.component';
import { HomewardComponent } from './components/homeward/homeward.component';

@NgModule({
  declarations: [
    AppComponent
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    CurriculumVitaeComponent,
    PersonalInfoComponent,
    ContactMeComponent,
    FlightComponent,
    HomewardComponent
  ],
  providers: [],
  bootstrap: [AppComponent]
})
export class AppModule { }
