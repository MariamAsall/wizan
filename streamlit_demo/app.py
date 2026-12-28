"""Shows the real Wizan frontend (the GitHub Pages demo) inside Streamlit."""
import streamlit as st

DEMO_URL = "https://mariamasall.github.io/wizan/"

st.set_page_config(page_title="Wizan demo", page_icon="🧠", layout="wide")
st.markdown(
    "<style>.block-container{padding:3rem 0 0;max-width:100%}</style>",
    unsafe_allow_html=True,
)
st.link_button("Open full screen", DEMO_URL)
st.iframe(DEMO_URL, height=850)
